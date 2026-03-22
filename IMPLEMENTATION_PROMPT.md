# Elevait — Comprehensive Implementation Prompt

> **Product Name:** Elevait (the "ai" in the name is styled in a different colour — blue gradient — everywhere it appears: logo, headers, page titles, meta tags, README. The trailing "t" is always present. Never "Elevai" — always "Elevait".)

---

## Context: What You're Working With

Elevait is an AI-powered career intelligence platform. The codebase is structured as:

- **Backend:** Python 3.11+ / FastAPI on port 8010 (`backend/`)
- **Frontend:** React 18 / Vite 6 / TailwindCSS 3 / Framer Motion on port 5180 (`frontend/`)
- **LLM:** TrueFoundry-hosted Claude via OpenAI-compatible SDK (`services/claude_client.py`)
- **Job Data:** python-jobspy scraping Indeed + Google Jobs, file-cached in `data/cached_jobs/`
- **News:** Google News RSS via feedparser
- **Resume Parsing:** pdfplumber (PDF) + python-docx (DOCX)

### Current Architecture (What Exists)

The backend has 4 "agents" in `backend/agents/` that are **not agents** — they are prompt-wrapper functions. Each one:
1. Formats a hardcoded system prompt + user message
2. Makes a single `ClaudeClient.chat()` call
3. Parses JSON from the response with regex + `json.loads()`
4. Returns a Pydantic model or falls back to hardcoded defaults

The pipeline in `main.py` is a hardcoded sequential waterfall:
```
POST /api/analyze → Profiler → Gap Analyst → Strategist → Response
```

No conditional routing. No error recovery. No tool use. No memory. No self-correction. No streaming. The `_extract_json()` function is duplicated 4 times across agent files.

The frontend is a 3-tab React SPA (Analyze, News, Resume Review) with glass morphism UI, Framer Motion animations, and light/dark mode.

### What Needs to Change

This implementation transforms Elevait from a prompt chain into a genuine agentic platform using **LangGraph** for orchestration and **DSPy** for output quality optimization, while overhauling the frontend for a journey-oriented UX.

---

## Phase 1: Backend — LangGraph Migration

### 1.1 Install Dependencies & Project Structure

Add to `backend/requirements.txt`:
```
langgraph>=0.4.0
langchain-core>=0.3.0
langchain-anthropic>=0.3.0
dspy>=2.6.0
```

Create new directory structure (keep old agents temporarily for reference):
```
backend/
├── graph/
│   ├── __init__.py
│   ├── state.py              # Shared TypedDict state definition
│   ├── nodes/
│   │   ├── __init__.py
│   │   ├── profiler.py       # Profiler node
│   │   ├── profiler_validator.py  # Validates profiler output quality
│   │   ├── job_scraper.py    # Job scraping node (tool-like)
│   │   ├── gap_analyst.py    # Gap analysis node
│   │   ├── strategist.py     # Strategy creation node
│   │   ├── strategy_validator.py  # Validates strategy feasibility
│   │   ├── resume_evaluator.py    # Resume eval node
│   │   └── resume_validator.py    # Self-critique for resume scores
│   ├── edges.py              # Conditional edge functions
│   ├── pipeline.py           # StateGraph definition & compilation
│   └── chat_agent.py         # ReAct agent for follow-up chat
├── dspy_modules/
│   ├── __init__.py
│   ├── signatures.py         # DSPy signatures (derived from models/schemas.py)
│   ├── modules.py            # DSPy modules wrapping signatures
│   ├── metrics.py            # Metric functions for optimization
│   ├── optimize.py           # Offline optimization script
│   └── artifacts/            # Stored optimized prompts/few-shot examples
│       └── .gitkeep
├── services/                 # Keep existing services as-is
├── models/                   # Keep existing schemas as-is
├── agents/                   # OLD — keep for reference, deprecate
└── main.py                   # Update to use graph/pipeline.py
```

### 1.2 Define the Shared State (`graph/state.py`)

The LangGraph state is the single source of truth flowing through the pipeline. Define it as a TypedDict:

```python
from typing import TypedDict, Optional, List, Dict, Any
from models.schemas import ProfilerResult, GapAnalysis, Strategy, ResumeEvalResult

class PipelineState(TypedDict, total=False):
    # Inputs
    resume_text: str
    quick_profile: Optional[Dict[str, Any]]
    target_role: str
    target_location: str
    target_jd: Optional[str]

    # Profiler outputs
    profiler_result: Optional[ProfilerResult]
    profiler_confidence: float  # 0.0-1.0, used for conditional routing

    # Job data
    scraped_jobs: List[Dict[str, Any]]
    jd_snippets: List[str]

    # Gap analysis outputs
    gap_analysis: Optional[GapAnalysis]

    # Strategy outputs
    strategy: Optional[Strategy]
    strategy_valid: bool

    # Resume eval (optional parallel path)
    resume_eval: Optional[ResumeEvalResult]

    # Error tracking
    errors: List[str]
    retry_count: int

    # Streaming events (for frontend SSE)
    current_node: str
    node_messages: List[Dict[str, str]]  # {"node": "profiler", "message": "Found 23 skills..."}
```

Key design decisions:
- `profiler_confidence` drives conditional edges (low confidence → ask user or retry)
- `node_messages` enables real-time streaming to the frontend
- `errors` accumulates rather than throws — partial results are better than total failure
- `retry_count` prevents infinite loops

### 1.3 Implement Graph Nodes (`graph/nodes/`)

Each node is a function that takes `PipelineState` and returns a partial state update.

**Profiler node** (`graph/nodes/profiler.py`):
- Call the DSPy-optimized profiler module (see Phase 2)
- Compute `profiler_confidence` based on: number of skills extracted, whether archetype was determined, whether years_experience > 0
- Emit a `node_message`: "Extracted {n} skills, identified archetype: {archetype}"
- If confidence < 0.3 and resume_text exists, fall back to the local keyword parser (keep the existing `_local_parse_resume` logic — it's good)

**Profiler validator** (`graph/nodes/profiler_validator.py`):
- Check: are there at least 3 skills? Is years_experience reasonable (0-50)? Is current_level one of the valid enum values?
- If invalid, set `profiler_confidence = 0.0` to trigger re-routing

**Job scraper node** (`graph/nodes/job_scraper.py`):
- Wrap existing `JobScraper.scrape()` + `extract_requirements()`
- If 0 jobs found, try broadening: remove location, try alternate role names
- Emit: "Found {n} job postings for {role} in {location}"

**Gap analyst node** (`graph/nodes/gap_analyst.py`):
- Use DSPy-optimized gap analysis module
- Receives profiler_result + jd_snippets from state
- Emit: "Readiness score: {score}%, {n} gaps identified"

**Strategist node** (`graph/nodes/strategist.py`):
- Use DSPy-optimized strategy module
- Emit: "Created {n}-phase plan, estimated {hours}h total"

**Strategy validator** (`graph/nodes/strategy_validator.py`):
- Check: total hours across phases > 0? weekly_hours between 5-40? ready_by_date is a valid future date?
- Check: priority_stack items match skills mentioned in gaps?
- If invalid, return `strategy_valid = False` to trigger a re-generation cycle

### 1.4 Define Conditional Edges (`graph/edges.py`)

```python
def after_profiler(state: PipelineState) -> str:
    """Route after profiler based on confidence."""
    if state.get("profiler_confidence", 0) < 0.3:
        if state.get("retry_count", 0) < 2:
            return "retry_profiler"  # Loop back with different prompt strategy
        return "scrape_jobs"  # Proceed anyway with low-quality profile
    return "scrape_jobs"

def after_strategy_validation(state: PipelineState) -> str:
    """Route after strategy validation."""
    if not state.get("strategy_valid", True):
        if state.get("retry_count", 0) < 1:
            return "strategist"  # Re-generate with validation feedback
        return "end"  # Accept imperfect strategy
    return "end"

def should_scrape_more(state: PipelineState) -> str:
    """If no jobs found, try broader search."""
    if len(state.get("scraped_jobs", [])) == 0:
        return "broaden_search"
    return "gap_analyst"
```

### 1.5 Compile the StateGraph (`graph/pipeline.py`)

```python
from langgraph.graph import StateGraph, START, END
from graph.state import PipelineState

def build_pipeline() -> StateGraph:
    graph = StateGraph(PipelineState)

    # Add nodes
    graph.add_node("profiler", profiler_node)
    graph.add_node("profiler_validator", profiler_validator_node)
    graph.add_node("scrape_jobs", job_scraper_node)
    graph.add_node("broaden_search", broaden_search_node)
    graph.add_node("gap_analyst", gap_analyst_node)
    graph.add_node("strategist", strategist_node)
    graph.add_node("strategy_validator", strategy_validator_node)

    # Define edges
    graph.add_edge(START, "profiler")
    graph.add_edge("profiler", "profiler_validator")
    graph.add_conditional_edges("profiler_validator", after_profiler, {
        "retry_profiler": "profiler",
        "scrape_jobs": "scrape_jobs",
    })
    graph.add_conditional_edges("scrape_jobs", should_scrape_more, {
        "broaden_search": "broaden_search",
        "gap_analyst": "gap_analyst",
    })
    graph.add_edge("broaden_search", "gap_analyst")
    graph.add_edge("gap_analyst", "strategist")
    graph.add_edge("strategist", "strategy_validator")
    graph.add_conditional_edges("strategy_validator", after_strategy_validation, {
        "strategist": "strategist",
        "end": END,
    })

    return graph.compile()
```

### 1.6 Streaming API Endpoint (`main.py`)

Replace the current `POST /api/analyze` with a **Server-Sent Events (SSE) endpoint** that streams node progress:

```python
from fastapi.responses import StreamingResponse
import json

@app.post("/api/analyze-stream")
async def analyze_stream(req: AnalyzeRequest):
    """Stream analysis results as each agent completes."""
    pipeline = build_pipeline()

    initial_state = {
        "resume_text": req.resume_text or "",
        "quick_profile": req.quick_profile.model_dump() if req.quick_profile else None,
        "target_role": req.target_role,
        "target_location": req.target_location or "Remote",
        "target_jd": req.target_jd,
        "errors": [],
        "retry_count": 0,
        "node_messages": [],
        "current_node": "",
    }

    async def event_stream():
        async for event in pipeline.astream(initial_state, stream_mode="updates"):
            for node_name, state_update in event.items():
                payload = {
                    "node": node_name,
                    "message": state_update.get("node_messages", [{}])[-1].get("message", ""),
                }
                # If this is the final node, include full results
                if node_name == "__end__" or "strategy" in state_update:
                    payload["results"] = {
                        "profiler_result": state_update.get("profiler_result"),
                        "gap_analysis": state_update.get("gap_analysis"),
                        "strategy": state_update.get("strategy"),
                    }
                yield f"data: {json.dumps(payload, default=str)}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")
```

Keep the existing `POST /api/analyze` as a non-streaming fallback (it just runs the graph synchronously and returns the final state).

### 1.7 Chat Agent with Tools (`graph/chat_agent.py`)

Replace the stateless chat in `strategist.py` with a LangGraph ReAct agent:

**Define tools:**
```python
@tool
def search_jobs(query: str, location: str = "Remote") -> str:
    """Search for current job postings matching the query."""
    # Wraps JobScraper.scrape()

@tool
def update_readiness_score(completed_skill: str, current_state: dict) -> str:
    """Recalculate readiness score after user reports learning a skill."""
    # Removes skill from gaps, recalculates score

@tool
def find_learning_resources(skill: str) -> str:
    """Find real learning resources for a specific skill."""
    # Could integrate with real APIs: Coursera, YouTube Data API, etc.

@tool
def adjust_strategy(phase_number: int, change_description: str) -> str:
    """Modify a specific phase of the strategy."""
    # Returns updated phase
```

**Build the chat agent:**
```python
from langgraph.prebuilt import create_react_agent

chat_agent = create_react_agent(
    model=llm,
    tools=[search_jobs, update_readiness_score, find_learning_resources, adjust_strategy],
    prompt="You are an Elevait career coach. You have the user's full career analysis..."
)
```

**Update `/api/chat` endpoint** to use this agent, passing conversation history + analysis context as the initial state.

---

## Phase 2: DSPy Integration

### 2.1 Define Signatures (`dspy_modules/signatures.py`)

Convert existing Pydantic models into DSPy signatures:

```python
import dspy
from typing import List

class ProfileResume(dspy.Signature):
    """Analyze a candidate's resume and extract a structured skill profile."""
    resume_text: str = dspy.InputField(desc="Full resume text or quick profile description")
    target_role: str = dspy.InputField(desc="The role the candidate is targeting", default="")

    skills: list = dspy.OutputField(desc="List of {name, category, proficiency} dicts")
    archetype: str = dspy.OutputField(desc="Career archetype label, e.g. 'Full-Stack Generalist'")
    years_experience: int = dspy.OutputField(desc="Total years of professional experience")
    strengths: list[str] = dspy.OutputField(desc="Top 3-5 key strengths")
    current_level: str = dspy.OutputField(desc="One of: junior, mid, senior, staff, principal")
    transferable_skills: list[str] = dspy.OutputField(desc="Skills transferable to other roles")

class AnalyzeGaps(dspy.Signature):
    """Compare a candidate's skills against real job requirements to identify gaps."""
    profile_summary: str = dspy.InputField(desc="Candidate's skill profile summary")
    jd_snippets: str = dspy.InputField(desc="Concatenated job description requirement snippets")
    target_role: str = dspy.InputField()

    readiness_score: int = dspy.OutputField(desc="0-100 readiness percentage")
    matched_skills: list = dspy.OutputField(desc="List of {name, current, required, status} dicts")
    gaps: list = dspy.OutputField(desc="List of {skill, importance, found_in_jds, estimated_hours, resource} dicts")
    market_insights: str = dspy.OutputField(desc="1-2 sentence market summary")
    summary: str = dspy.OutputField(desc="2-3 sentence plain-English summary")

class CreateStrategy(dspy.Signature):
    """Create a phased upskilling strategy from profile and gap analysis."""
    profile_summary: str = dspy.InputField()
    gap_summary: str = dspy.InputField()
    readiness_score: int = dspy.InputField()

    phases: list = dspy.OutputField(desc="List of phase dicts with tasks")
    priority_stack: list[str] = dspy.OutputField(desc="Skills ordered by priority")
    skip_list: list[str] = dspy.OutputField(desc="Skills to skip for now")
    portfolio_projects: list = dspy.OutputField(desc="Project suggestions addressing gaps")
    weekly_hours_needed: int = dspy.OutputField()
    ready_by_date: str = dspy.OutputField(desc="ISO date string")

class EvaluateResume(dspy.Signature):
    """Evaluate a resume's ATS compatibility, format, and content quality."""
    resume_text: str = dspy.InputField()
    target_role: str = dspy.InputField(default="")

    ats_score: int = dspy.OutputField(desc="0-100 ATS compatibility score")
    format_score: int = dspy.OutputField(desc="0-100 format/structure score")
    content_score: int = dspy.OutputField(desc="0-100 content quality score")
    overall_score: int = dspy.OutputField(desc="0-100 weighted overall score")
    sections: list = dspy.OutputField(desc="Section-by-section analysis")
    issues: list = dspy.OutputField(desc="Issues with severity")
    suggestions: list[str] = dspy.OutputField(desc="Improvement suggestions")
    missing_keywords: list[str] = dspy.OutputField(desc="Keywords to add for target role")
    summary: str = dspy.OutputField(desc="2-3 sentence assessment")
```

### 2.2 Build DSPy Modules with Assertions (`dspy_modules/modules.py`)

```python
import dspy

class ProfilerModule(dspy.Module):
    def __init__(self):
        self.profile = dspy.ChainOfThought(ProfileResume)

    def forward(self, resume_text, target_role=""):
        result = self.profile(resume_text=resume_text, target_role=target_role)

        # Assertions for quality
        dspy.Assert(
            len(result.skills) >= 3,
            "Must extract at least 3 skills from any resume"
        )
        dspy.Assert(
            result.current_level in ("junior", "mid", "senior", "staff", "principal"),
            f"current_level must be a valid level, got: {result.current_level}"
        )
        dspy.Assert(
            0 <= result.years_experience <= 50,
            f"years_experience must be 0-50, got: {result.years_experience}"
        )
        return result

class GapAnalystModule(dspy.Module):
    def __init__(self):
        self.analyze = dspy.ChainOfThought(AnalyzeGaps)

    def forward(self, profile_summary, jd_snippets, target_role):
        result = self.analyze(
            profile_summary=profile_summary,
            jd_snippets=jd_snippets,
            target_role=target_role
        )

        # Assertions
        dspy.Assert(
            0 <= result.readiness_score <= 100,
            f"readiness_score must be 0-100, got: {result.readiness_score}"
        )
        dspy.Assert(
            not (result.readiness_score > 80 and len(result.gaps) > 5),
            "High readiness (>80) with many gaps (>5) is contradictory"
        )
        dspy.Assert(
            not (result.readiness_score < 30 and len(result.gaps) == 0),
            "Low readiness (<30) with zero gaps is contradictory"
        )
        return result

class ResumeEvalModule(dspy.Module):
    def __init__(self):
        self.evaluate = dspy.ChainOfThought(EvaluateResume)

    def forward(self, resume_text, target_role=""):
        result = self.evaluate(resume_text=resume_text, target_role=target_role)

        # Cross-score consistency assertions
        critical_issues = [i for i in result.issues if i.get("severity") == "critical"]
        dspy.Assert(
            not (result.ats_score > 70 and len(critical_issues) >= 3),
            "ATS score >70 should not have 3+ critical issues"
        )
        dspy.Assert(
            abs(result.overall_score - (result.ats_score + result.format_score + result.content_score) / 3) < 15,
            "Overall score should be roughly the average of sub-scores"
        )
        return result
```

### 2.3 Metric Functions (`dspy_modules/metrics.py`)

```python
def profiler_metric(example, prediction, trace=None):
    """Score profiler output quality."""
    score = 0.0

    # Did it extract skills?
    skills = prediction.skills if hasattr(prediction, 'skills') else []
    if len(skills) >= 5: score += 0.3
    elif len(skills) >= 3: score += 0.15

    # Are skills actually mentioned in the resume?
    resume_lower = example.resume_text.lower()
    matched = sum(1 for s in skills if s.get("name", "").lower() in resume_lower)
    if skills:
        score += 0.3 * (matched / len(skills))

    # Valid level?
    if prediction.current_level in ("junior", "mid", "senior", "staff", "principal"):
        score += 0.2

    # Reasonable years?
    if 0 <= prediction.years_experience <= 50:
        score += 0.2

    return score

def gap_analysis_metric(example, prediction, trace=None):
    """Score gap analysis consistency and quality."""
    score = 0.0

    # Score in valid range
    if 0 <= prediction.readiness_score <= 100:
        score += 0.15

    # Consistency: more gaps → lower score
    gap_count = len(prediction.gaps) if hasattr(prediction, 'gaps') else 0
    matched_count = len(prediction.matched_skills) if hasattr(prediction, 'matched_skills') else 0
    total = gap_count + matched_count
    if total > 0:
        expected_range_low = max(0, 100 - gap_count * 12)
        expected_range_high = min(100, matched_count * 15 + 20)
        if expected_range_low <= prediction.readiness_score <= expected_range_high:
            score += 0.35

    # Has market insights?
    if prediction.market_insights and len(prediction.market_insights) > 20:
        score += 0.15

    # Has summary?
    if prediction.summary and len(prediction.summary) > 30:
        score += 0.15

    # Gaps have resources?
    gaps_with_resources = sum(1 for g in (prediction.gaps or []) if g.get("resource", {}).get("name"))
    if gap_count > 0:
        score += 0.2 * (gaps_with_resources / gap_count)

    return score

def resume_eval_metric(example, prediction, trace=None):
    """Score resume evaluation consistency."""
    score = 0.0

    # All scores in range
    for field in ['ats_score', 'format_score', 'content_score', 'overall_score']:
        val = getattr(prediction, field, -1)
        if 0 <= val <= 100:
            score += 0.1

    # Overall is roughly the mean of sub-scores
    sub_avg = (prediction.ats_score + prediction.format_score + prediction.content_score) / 3
    if abs(prediction.overall_score - sub_avg) < 10:
        score += 0.2

    # Has section analysis
    if len(prediction.sections) >= 4:
        score += 0.15

    # Critical issues align with low scores
    critical = [i for i in prediction.issues if i.get("severity") == "critical"]
    if prediction.overall_score < 50 and len(critical) >= 2:
        score += 0.15  # Low score + many critical issues = consistent
    elif prediction.overall_score >= 70 and len(critical) <= 1:
        score += 0.15  # High score + few critical issues = consistent

    return score
```

### 2.4 Optimization Script (`dspy_modules/optimize.py`)

```python
"""
Offline optimization script. Run manually:
    cd backend && python -m dspy_modules.optimize

This produces optimized artifacts in dspy_modules/artifacts/
"""
import dspy
from dspy_modules.signatures import *
from dspy_modules.modules import ProfilerModule, GapAnalystModule, ResumeEvalModule
from dspy_modules.metrics import profiler_metric, gap_analysis_metric, resume_eval_metric

# Configure DSPy with your LLM
lm = dspy.LM(
    model="openai/your-model-name",
    api_base="your-truefoundry-url",
    api_key="your-key",
)
dspy.configure(lm=lm)

# Load dev set (you create this — see instructions below)
# Format: list of dspy.Example with input fields populated
profiler_devset = load_devset("dspy_modules/devsets/profiler_dev.json")
gap_devset = load_devset("dspy_modules/devsets/gap_analysis_dev.json")
resume_devset = load_devset("dspy_modules/devsets/resume_eval_dev.json")

# Optimize each module
for module_cls, metric, devset, name in [
    (ProfilerModule, profiler_metric, profiler_devset, "profiler"),
    (GapAnalystModule, gap_analysis_metric, gap_devset, "gap_analyst"),
    (ResumeEvalModule, resume_eval_metric, resume_devset, "resume_eval"),
]:
    optimizer = dspy.MIPROv2(metric=metric, auto="medium")
    optimized = optimizer.compile(module_cls(), trainset=devset)
    optimized.save(f"dspy_modules/artifacts/{name}_optimized")
    print(f"Saved optimized {name} module")
```

**Creating the dev set (one-time manual effort):**

1. Gather 20-30 resumes (real or synthetic)
2. For each resume, run through your CURRENT pipeline
3. Manually review and correct the output (fix wrong skills, adjust readiness scores, etc.)
4. Save as JSON: `[{"resume_text": "...", "expected_skills": [...], ...}, ...]`
5. This is your ground truth. Takes 2-3 days of focused work.

### 2.5 Loading Optimized Modules in Production

In your LangGraph nodes, load the pre-optimized DSPy modules:

```python
# In graph/nodes/profiler.py
from dspy_modules.modules import ProfilerModule
import os

ARTIFACTS_DIR = os.path.join(os.path.dirname(__file__), "../../dspy_modules/artifacts")

_profiler_module = None

def get_profiler():
    global _profiler_module
    if _profiler_module is None:
        _profiler_module = ProfilerModule()
        artifact_path = os.path.join(ARTIFACTS_DIR, "profiler_optimized")
        if os.path.exists(artifact_path):
            _profiler_module.load(artifact_path)
    return _profiler_module
```

---

## Phase 3: Frontend Overhaul

### 3.1 Product Name Enforcement

**Every occurrence** of the product name must be:
- Text: "Elevait" (never "Elevai")
- Styled: "Elev" in primary text colour, "ai" in blue gradient (`text-gradient-ai` class), "t" in primary text colour
- Example in JSX: `<span className="text-content-primary">Elev</span><span className="text-gradient-ai">ai</span><span className="text-content-primary">t</span>`

Check and fix: header logo in `App.jsx`, landing page hero, HTML `<title>`, meta tags, any README or documentation references.

Currently in `App.jsx` line 191-193, the logo renders "Elevai" without the trailing "t". Fix this.

### 3.2 SSE-Powered Analysis Pipeline

Replace the fake timer-based progress in `App.jsx` (lines 125-131) with real SSE consumption:

```javascript
const handleAnalyze = useCallback(async (payload) => {
    setStep('analyzing')
    setError(null)

    const eventSource = new EventSource('/api/analyze-stream?' + new URLSearchParams(payload))
    // Or use fetch with ReadableStream for POST:

    const response = await fetch('/api/analyze-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    })

    const reader = response.body.getReader()
    const decoder = new TextDecoder()

    while (true) {
        const { done, value } = await reader.read()
        if (done) break

        const lines = decoder.decode(value).split('\n')
        for (const line of lines) {
            if (line.startsWith('data: ')) {
                const event = JSON.parse(line.slice(6))
                // Update agent status based on real node completion
                setAgentStatuses(prev => ({
                    ...prev,
                    [event.node]: 'done'
                }))
                setNodeMessages(prev => [...prev, event.message])

                // If final results included
                if (event.results) {
                    setResults(event.results)
                    setStep('results')
                }
            }
        }
    }
}, [])
```

Update `AgentPipeline.jsx` to show real node messages instead of static descriptions:
- Each agent card should display the actual message from the backend ("Found 23 skills...", "Analyzed 8 job postings...")
- Progress bars should be replaced with a simple active/done indicator (since real progress is non-linear)

### 3.3 Stepped Landing Input (Progressive Disclosure)

Restructure `LandingInput.jsx` into a wizard flow:

**Step 1: Target Role** (one centered input, large)
```
"What role are you targeting?"
[__Senior ML Engineer______________]
                              [Continue →]
```

**Step 2: Your Background** (three cards to choose method)
```
"How would you like to share your background?"
[📄 Upload Resume] [📋 Paste Resume] [⚡ Quick Profile]
```
Only the selected method's input appears.

**Step 3: Additional Context** (collapsed by default)
```
[+ Add location, job description, or other context]
```
Expands to show location + JD fields.

**Step 4: Submit**
```
[✨ Analyze My Career Path →]
```

Use Framer Motion `AnimatePresence` to transition between steps. Track step state as `landingStep: 1 | 2 | 3 | 4`.

### 3.4 Results Page Restructuring

**Hero section:** Readiness score as the dominant visual. Move `ReadinessScore` out of the collapsed GapAnalystCard to the top level. Below it, show the verdict as a sentence: "You're {score}% ready for {role} — {n} gaps to close."

**Top 3 actions:** Below the hero, show the 3 most critical gaps as action cards: "Learn {skill} (~{hours}h) — {importance}". These link/scroll to the full gap details.

**Section collapse defaults:**
- Analysis Snapshot: **open** (but redesigned as the hero above)
- Skill Profile: **collapsed** (detail view, not primary)
- Gap Analysis: **open** (this is the core value)
- Career Strategy: **collapsed** (read after understanding gaps)
- Job Postings: **collapsed**
- Chat: **floating FAB**, not inline

**Floating chat button:** Add a fixed-position button (bottom-right) that opens a slide-over panel for chat. The chat panel should:
- Be accessible from any scroll position
- Show contextual suggestions based on what the user last viewed (via a `lastViewedSection` state)
- Include "Ask about this" buttons on individual gap items and strategy tasks

### 3.5 State Persistence

Add localStorage persistence for analysis results:

```javascript
// On receiving results:
localStorage.setItem('elevait-last-analysis', JSON.stringify({
    results,
    targetRole,
    location,
    timestamp: Date.now()
}))

// On app mount:
useEffect(() => {
    const saved = localStorage.getItem('elevait-last-analysis')
    if (saved) {
        const { results, targetRole, timestamp } = JSON.parse(saved)
        const hoursSince = (Date.now() - timestamp) / (1000 * 60 * 60)
        if (hoursSince < 24) {
            // Show "Continue where you left off?" banner
            setSavedResults({ results, targetRole })
        }
    }
}, [])
```

### 3.6 Cross-Tab Integration

After analysis completes:
- **News tab** should auto-filter to articles matching the user's top 3 skill gaps (not just target role)
- **Resume Review tab** should auto-populate with the resume text used in analysis, and show a prompt: "Your resume was already analyzed. Tap to see your ATS score."
- If resume evaluation hasn't been run but analysis has, trigger it automatically in the background and surface the score as a card in the results dashboard

### 3.7 Accessibility Fixes

Apply these across all components:
- `CollapsibleSection`: add `aria-expanded={isOpen}`, `aria-controls="section-{id}"`, `role="button"`
- `SkillGapMatrix`: add text labels alongside colour dots (currently colour-only status indicators)
- `ReadinessScore` SVG: add `<title>` element and `aria-label`
- Add `@media (prefers-reduced-motion: reduce)` to disable Framer Motion animations
- Manage focus: when results load, focus the hero section programmatically

### 3.8 Mobile Responsiveness Fix

`SkillGapMatrix.jsx` uses `grid-cols-[1.2fr_110px_110px_72px]` which breaks on mobile. Add:

```jsx
// Desktop: table layout
<div className="hidden sm:block">
    {/* existing grid table */}
</div>

// Mobile: card layout
<div className="sm:hidden space-y-3">
    {sorted.map((gap) => (
        <div className="glass-subtle p-3 rounded-xl">
            <div className="flex justify-between items-center mb-2">
                <span className="text-sm font-medium">{gap.name}</span>
                <StatusDot status={gap.status} />
            </div>
            <div className="space-y-1.5">
                <LevelBar label="Current" level={gap.current} />
                <LevelBar label="Required" level={gap.required} />
            </div>
        </div>
    ))}
</div>
```

### 3.9 Performance: Reduce Animation Load

- Replace per-item stagger animations in `ProfilerCard` and `SkillGapMatrix` with container-level fade-ins
- Add `prefers-reduced-motion` check:
```javascript
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
// Pass to Framer Motion: animate={prefersReducedMotion ? false : variants}
```
- Limit concurrent Framer Motion instances: animate sections only when they scroll into view (intersection observer), not all at once on page load

---

## Phase 4: Testing Strategy

### 4.1 Backend Tests

Create `backend/tests/`:

**Unit tests:**
- `test_state.py` — PipelineState validation
- `test_nodes.py` — Each node function with mocked LLM responses
- `test_edges.py` — Conditional edge routing logic
- `test_dspy_modules.py` — DSPy modules with mocked LM
- `test_metrics.py` — Metric functions with known inputs/outputs

**Integration tests:**
- `test_pipeline.py` — Full graph execution with mocked LLM (verify node ordering, state flow, error handling)
- `test_streaming.py` — SSE endpoint returns correctly formatted events
- `test_chat_agent.py` — Chat agent with mocked tools

**Quality tests (run with real LLM, slower):**
- `test_output_quality.py` — Run 5 sample resumes through the pipeline, assert metric scores above thresholds
- `test_consistency.py` — Run the same resume 3 times, assert readiness score variance < 5 points

### 4.2 Frontend Tests

- `LandingInput.test.jsx` — Wizard step progression, validation
- `AgentPipeline.test.jsx` — SSE event handling, status updates
- `ResultsPage.test.jsx` — Section collapse/expand, scroll navigation
- `ChatPanel.test.jsx` — Message sending, suggestion clicks
- `Accessibility.test.jsx` — ARIA attributes, focus management, keyboard navigation

### 4.3 End-to-End Tests

Use Playwright:
- Full flow: upload resume → watch pipeline stream → view results → ask chat question → export PDF
- Quick profile flow: fill quick form → get results
- Resume review flow: upload → evaluate → view scores
- Cross-tab: analyze → switch to news → verify filtered articles

---

## Phase 5: Deployment

### 5.1 Environment Variables

Add to `.env`:
```
# Existing
TRUEFOUNDRY_API_KEY=...
TRUEFOUNDRY_API_URL=...
claude_4_5_model=...

# New for DSPy (uses same LLM)
DSPY_LM_MODEL=openai/${claude_4_5_model}
DSPY_LM_API_BASE=${TRUEFOUNDRY_API_URL}
DSPY_LM_API_KEY=${TRUEFOUNDRY_API_KEY}
```

### 5.2 DSPy Optimization CI

Add a script or CI step:
```bash
# Run before deployment (not in production hot path)
cd backend && python -m dspy_modules.optimize
# This produces artifacts/ files that get deployed with the app
```

Re-run when:
- LLM model changes
- Dev set is updated with new examples
- Monthly scheduled optimization (cron)
- Quality drift detected (automated metric monitoring)

### 5.3 Quality Monitoring (Post-Launch)

Create `scripts/quality_canary.py`:
```python
"""
Run nightly. Takes 10 saved inputs, runs through pipeline,
compares against expected outputs. Alerts if quality drops.
"""
# Load 10 canary inputs from dspy_modules/devsets/canary.json
# Run each through the pipeline
# Compute metrics
# If average metric < threshold, send alert (email/Slack/PagerDuty)
```

### 5.4 Deployment Checklist

Before deploying:
- [ ] All `_extract_json()` duplications replaced by DSPy structured output
- [ ] `POST /api/analyze-stream` SSE endpoint working
- [ ] `POST /api/analyze` kept as non-streaming fallback
- [ ] DSPy artifacts generated and committed to `dspy_modules/artifacts/`
- [ ] Frontend SSE consumption working (test with curl first)
- [ ] Product name "Elevait" correct everywhere (search for "Elevai" without "t")
- [ ] localStorage persistence working (test with page refresh)
- [ ] Chat FAB working and accessible from all scroll positions
- [ ] Mobile layout for SkillGapMatrix working on 375px
- [ ] `prefers-reduced-motion` respected
- [ ] ARIA attributes added to interactive elements
- [ ] All backend tests passing
- [ ] All frontend tests passing
- [ ] E2E Playwright tests passing
- [ ] Quality canary script running against staging

---

## Implementation Order (Recommended)

1. **Backend LangGraph state + pipeline** (Phase 1.1-1.5) — the structural foundation
2. **SSE streaming endpoint** (Phase 1.6) — unlocks real progress in frontend
3. **DSPy signatures + modules** (Phase 2.1-2.3) — replaces prompt templates
4. **Dev set creation + optimization** (Phase 2.4-2.5) — improves output quality
5. **Frontend SSE integration** (Phase 3.2) — real pipeline progress
6. **Product name fix** (Phase 3.1) — quick win
7. **Stepped landing input** (Phase 3.3) — UX improvement
8. **Results page restructure** (Phase 3.4) — UX improvement
9. **Chat agent with tools** (Phase 1.7) — enhances chat
10. **Floating chat FAB** (Phase 3.5) — surfaces chat
11. **State persistence + cross-tab** (Phase 3.5-3.6) — retention
12. **Accessibility + mobile + performance** (Phase 3.7-3.9) — polish
13. **Testing** (Phase 4) — run throughout, formalize at end
14. **Deployment + monitoring** (Phase 5) — go live

Each step should follow: **Re-evaluate** (read current state) → **Reason** (does the plan still make sense?) → **Implement** (make changes) → **Test** (verify) → **Deploy** (to staging, then production).
