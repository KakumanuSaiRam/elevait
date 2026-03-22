"""
Profiler node -- analyses a resume or quick profile and produces a structured
skill profile dict.  Uses the existing ClaudeClient (OpenAI-compatible,
TrueFoundry-backed) directly, NOT a LangChain LLM wrapper.
"""

import json
import re
import logging
from typing import Dict, Any, List, Optional

from graph.state import PipelineState

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# DSPy-optimized module loader (optional, offline-optimized artifacts)
# ---------------------------------------------------------------------------


def _try_dspy_profiler(resume_text: str, target_role: str) -> dict | None:
    """Try to use DSPy-optimized profiler if artifacts exist. Returns None if not available."""
    try:
        import dspy
        from dspy_modules.modules import ProfilerModule
        import os

        artifact_path = os.path.join(os.path.dirname(__file__), "../../dspy_modules/artifacts/profiler_optimized")
        if not os.path.exists(artifact_path):
            return None

        module = ProfilerModule()
        module.load(artifact_path)
        result = module(resume_text=resume_text, target_role=target_role)

        return {
            "skills": result.skills if hasattr(result, 'skills') else [],
            "archetype": getattr(result, 'archetype', ''),
            "years_experience": getattr(result, 'years_experience', 0),
            "strengths": getattr(result, 'strengths', []),
            "current_level": getattr(result, 'current_level', ''),
            "transferable_skills": getattr(result, 'transferable_skills', []),
        }
    except Exception:
        return None


# ---------------------------------------------------------------------------
# Keyword dictionary for offline / fallback resume parsing
# ---------------------------------------------------------------------------

SKILL_KEYWORDS: Dict[str, List[str]] = {
    "language": [
        "python", "java", "javascript", "typescript", "go", "rust", "c++",
        "c#", "ruby", "php", "scala", "kotlin", "swift", "r", "sql", "bash",
        "shell",
    ],
    "framework": [
        "react", "angular", "vue", "next.js", "nextjs", "django", "flask",
        "fastapi", "spring", "express", "node.js", "nodejs", "rails",
        "laravel", ".net", "tensorflow", "pytorch", "langchain", "langgraph",
        "dspy", "streamlit",
    ],
    "cloud": [
        "aws", "gcp", "azure", "docker", "kubernetes", "terraform", "ci/cd",
        "jenkins", "github actions",
    ],
    "database": [
        "postgresql", "mysql", "mongodb", "redis", "elasticsearch",
        "dynamodb", "cassandra", "snowflake", "bigquery", "redshift",
        "trino", "clickhouse",
    ],
    "ai_ml": [
        "machine learning", "deep learning", "nlp", "computer vision", "llm",
        "rag", "genai", "generative ai", "transformers", "fine-tuning",
        "prompt engineering", "multi-agent", "swarm", "agentic", "vector",
        "embeddings", "rlaif", "rlhf", "mcp",
    ],
    "data": [
        "spark", "kafka", "airflow", "dbt", "etl", "data pipeline",
        "data warehouse", "olap", "medallion architecture", "looker",
        "tableau", "superset", "power bi", "qlikview", "data studio",
        "text-to-sql",
    ],
    "methodology": [
        "agile", "scrum", "kanban", "devops", "mlops", "a/b testing",
        "a/b experimentation",
    ],
    "product": [
        "product management", "product roadmap", "product strategy",
        "stakeholder management", "user research", "product analytics",
        "cost-benefit analysis", "rapid prototyping",
    ],
    "soft_skill": [
        "leadership", "communication", "cross-functional",
        "team management", "mentoring", "presentation",
    ],
}

# ---------------------------------------------------------------------------
# System prompt -- same high-quality prompt as the existing ProfilerAgent
# ---------------------------------------------------------------------------

PROFILER_SYSTEM_PROMPT = """\
You are an expert career profiler. Your job is to analyze a candidate's background
and produce a structured JSON assessment.

Given either a full resume or a quick profile, extract:
1. **skills** - list of {name, category, proficiency} where category is one of
   "language", "framework", "tool", "cloud", "database", "methodology", "soft_skill", "domain"
   and proficiency is "beginner", "intermediate", "advanced", or "expert".
2. **archetype** - a short label like "Full-Stack Generalist", "Data Engineering Specialist", etc.
3. **years_experience** - integer total years of professional experience.
4. **strengths** - top 3-5 strengths as short phrases.
5. **current_level** - one of "junior", "mid", "senior", "staff", "principal".
6. **transferable_skills** - skills that transfer well to other roles.

For each skill, also include an "evidence" field containing the exact quote(s) from the resume that justify this skill extraction. Example:
{"name": "Python", "category": "language", "proficiency": "advanced", "evidence": ["Led Python migration of 3 microservices", "5+ years Python including Django"]}

Respond with ONLY valid JSON (no markdown fences, no commentary). Use this exact schema:
{
  "skills": [{"name": "...", "category": "...", "proficiency": "...", "evidence": ["..."]}],
  "archetype": "...",
  "years_experience": 0,
  "strengths": ["..."],
  "current_level": "...",
  "transferable_skills": ["..."]
}
"""

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _extract_json(text: str) -> str:
    """Strip markdown fences and extract the outermost JSON object."""
    text = re.sub(r"```(?:json)?\s*", "", text)
    text = re.sub(r"```", "", text)
    text = text.strip()
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        return text[start : end + 1]
    return text


# ---------------------------------------------------------------------------
# Offline / fallback parsers (no API call required)
# ---------------------------------------------------------------------------


def _local_parse_resume(resume_text: str) -> Dict[str, Any]:
    """
    Parse a resume locally using regex and keyword matching.
    Works entirely offline -- mirrors the logic in agents/profiler.py.
    """
    text_lower = resume_text.lower()

    # ── 1. Extract years of experience ────────────────────────────────────
    years = 0.0
    yoe_matches = re.findall(r"(\d+\.?\d*)\+?\s*years", text_lower)
    if yoe_matches:
        years = max(float(y) for y in yoe_matches)

    # Date-range heuristic: "2015 - present", "2018 - 2023"
    if years == 0.0:
        date_ranges = re.findall(
            r"(20\d{2})\s*[-\u2013]\s*(present|current|now|20\d{2})", text_lower
        )
        if date_ranges:
            spans = []
            for start_yr, end_yr in date_ranges:
                end = 2026 if end_yr in ("present", "current", "now") else int(end_yr)
                spans.append(end - int(start_yr))
            years = max(spans) if spans else 0.0

    years_int = int(round(years))

    # ── 2. Extract skills via keyword dictionary ──────────────────────────
    expert_indicators = re.compile(
        r"(?:expert|led|architected|designed|senior|principal|staff|"
        r"built from scratch|owned|spearheaded|deep expertise)",
        re.IGNORECASE,
    )
    beginner_indicators = re.compile(
        r"(?:learning|basic|familiar|exposure|some experience|"
        r"beginner|introductory|coursework)",
        re.IGNORECASE,
    )

    skills: List[Dict[str, str]] = []
    category_counts: Dict[str, int] = {}

    for category, keywords in SKILL_KEYWORDS.items():
        for kw in keywords:
            pattern = re.compile(
                r"(?<![a-zA-Z])" + re.escape(kw) + r"(?![a-zA-Z])",
                re.IGNORECASE,
            )
            match = pattern.search(resume_text)
            if match:
                start = max(0, match.start() - 200)
                end = min(len(resume_text), match.end() + 200)
                context = resume_text[start:end]

                if expert_indicators.search(context):
                    proficiency = "advanced"
                elif beginner_indicators.search(context):
                    proficiency = "beginner"
                else:
                    proficiency = "intermediate"

                # Extract evidence span (50 chars of context around the match)
                evidence_start = max(0, match.start() - 30)
                evidence_end = min(len(resume_text), match.end() + 50)
                evidence_span = resume_text[evidence_start:evidence_end].strip()

                skills.append({
                    "name": kw,
                    "category": category,
                    "proficiency": proficiency,
                    "evidence": [evidence_span],
                })
                category_counts[category] = category_counts.get(category, 0) + 1

    # ── 3. Determine current level from years ─────────────────────────────
    if years < 2:
        current_level = "junior"
    elif years < 5:
        current_level = "mid"
    elif years < 8:
        current_level = "senior"
    elif years < 12:
        current_level = "staff"
    else:
        current_level = "principal"

    # ── 4. Archetype from top skill categories ────────────────────────────
    archetype_map = {
        "ai_ml": "AI/ML Specialist",
        "data": "Data Engineering Specialist",
        "cloud": "Cloud & Infrastructure Specialist",
        "framework": "Full-Stack Developer",
        "language": "Software Engineer",
        "database": "Data Platform Engineer",
        "methodology": "Engineering Process Lead",
        "product": "Technical Product Leader",
        "soft_skill": "Engineering Leader",
    }
    if category_counts:
        top_cat = max(category_counts, key=category_counts.get)  # type: ignore[arg-type]
        archetype = archetype_map.get(top_cat, "General Technologist")
    else:
        archetype = "General Professional"

    # ── 5. Strengths from skills ──────────────────────────────────────────
    advanced_skills = [s["name"] for s in skills if s["proficiency"] in ("advanced", "expert")]
    strengths = advanced_skills[:5] if advanced_skills else [s["name"] for s in skills[:3]]

    # ── 6. Transferable skills ────────────────────────────────────────────
    transferable_categories = {"soft_skill", "methodology", "product"}
    transferable = [s["name"] for s in skills if s["category"] in transferable_categories]

    logger.info(
        "Local resume parse: %d skills, %d years, level=%s, archetype=%s",
        len(skills), years_int, current_level, archetype,
    )

    return {
        "skills": skills,
        "archetype": archetype,
        "years_experience": years_int,
        "strengths": strengths,
        "current_level": current_level,
        "transferable_skills": transferable,
    }


def _quick_profile_fallback(quick_profile: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Build a minimal profile dict from a quick-profile input."""
    if not quick_profile:
        return {
            "skills": [],
            "archetype": "General Professional",
            "years_experience": 0,
            "strengths": [],
            "current_level": "mid",
            "transferable_skills": [],
        }

    skills = [
        {"name": s, "category": "unknown", "proficiency": "intermediate"}
        for s in quick_profile.get("top_skills", [])
    ]
    yoe = int(quick_profile.get("years_experience", 0))

    if yoe < 2:
        level = "junior"
    elif yoe < 5:
        level = "mid"
    elif yoe < 8:
        level = "senior"
    elif yoe < 12:
        level = "staff"
    else:
        level = "principal"

    return {
        "skills": skills,
        "archetype": "General Professional",
        "years_experience": yoe,
        "strengths": quick_profile.get("top_skills", [])[:3],
        "current_level": level,
        "transferable_skills": [],
    }


# ---------------------------------------------------------------------------
# LangGraph node function
# ---------------------------------------------------------------------------


def profiler_node(state: PipelineState) -> dict:
    """Extract skill profile from resume text or quick profile."""
    from services.claude_client import ClaudeClient

    resume_text = state.get("resume_text", "")
    quick_profile = state.get("quick_profile")
    target_role = state.get("target_role", "")

    # Build user message
    if resume_text:
        user_msg = (
            f"Analyze this resume for the target role '{target_role}':\n\n"
            f"{resume_text}"
        )
    elif quick_profile:
        user_msg = (
            f"Analyze this quick profile for target role '{target_role}':\n\n"
            f"Current Role: {quick_profile.get('current_role', 'N/A')}\n"
            f"Years: {quick_profile.get('years_experience', 'N/A')}\n"
            f"Skills: {', '.join(quick_profile.get('top_skills', []))}"
        )
    else:
        return {
            "profiler_result": None,
            "profiler_confidence": 0.0,
            "errors": ["No resume text or quick profile provided"],
            "current_node": "profiler",
            "node_messages": [{"node": "profiler", "message": "No input provided", "tools_used": [
                {"tool": "Resume Parser", "description": "No resume or profile data was provided to parse"},
            ]}],
        }

    # Try DSPy-optimized module first
    dspy_result = _try_dspy_profiler(resume_text or str(quick_profile), target_role)
    if dspy_result and len(dspy_result.get("skills", [])) >= 3:
        skills = dspy_result.get("skills", [])
        archetype = dspy_result.get("archetype", "Professional")
        return {
            "profiler_result": dspy_result,
            "profiler_confidence": 0.9,
            "current_node": "profiler",
            "node_messages": [{"node": "profiler", "message": f"Found {len(skills)} skills \u2022 {archetype} (optimized)", "tools_used": [
                {"tool": "Resume Parser", "description": "Extracted text and identified key sections from your resume"},
                {"tool": "Skill Matcher", "description": f"Matched {len(skills)} skills against our database of {len(SKILL_KEYWORDS)} technology categories"},
                {"tool": "Experience Analyzer", "description": f"Identified {dspy_result.get('years_experience', 0)} years of experience and {dspy_result.get('current_level', 'unknown')} seniority level"},
            ]}],
        }

    try:
        from graph.nodes.react_wrapper import react_call

        client = ClaudeClient()
        data, react_confidence, raw = react_call(
            client,
            PROFILER_SYSTEM_PROMPT,
            user_msg,
            temperature=0.2,
        )

        # Combine ReAct confidence with structural checks
        skills = data.get("skills", [])
        struct_confidence = 0.0
        if len(skills) >= 5:
            struct_confidence += 0.4
        elif len(skills) >= 3:
            struct_confidence += 0.2
        if data.get("archetype"):
            struct_confidence += 0.2
        if data.get("years_experience", 0) > 0:
            struct_confidence += 0.2
        if data.get("current_level") in ("junior", "mid", "senior", "staff", "principal"):
            struct_confidence += 0.2

        # Blend: 60% ReAct self-assessed confidence, 40% structural
        blended = 0.6 * (react_confidence / 100.0) + 0.4 * min(struct_confidence, 1.0)

        archetype = data.get("archetype", "Professional")
        msg = f"Found {len(skills)} skills \u2022 {archetype} (confidence: {react_confidence}%)"

        return {
            "profiler_result": data,
            "profiler_confidence": min(blended, 1.0),
            "current_node": "profiler",
            "node_messages": [{"node": "profiler", "message": msg, "confidence": react_confidence, "tools_used": [
                {"tool": "Resume Parser", "description": "Extracted text and identified key sections from your resume"},
                {"tool": "Skill Matcher", "description": f"Matched {len(skills)} skills against our database of {len(SKILL_KEYWORDS)} technology categories"},
                {"tool": "Experience Analyzer", "description": f"Identified {data.get('years_experience', 0)} years of experience and {data.get('current_level', 'unknown')} seniority level"},
            ]}],
        }

    except Exception as e:
        logger.error("Profiler API failed: %s", e)

        # Fall back to local parsing
        if resume_text:
            local_result = _local_parse_resume(resume_text)
        else:
            local_result = _quick_profile_fallback(quick_profile)

        confidence = 0.3 if len(local_result.get("skills", [])) >= 3 else 0.1

        local_skills = local_result.get("skills", [])
        return {
            "profiler_result": local_result,
            "profiler_confidence": confidence,
            "errors": [f"Profiler API failed, used local parser: {str(e)[:100]}"],
            "current_node": "profiler",
            "node_messages": [
                {
                    "node": "profiler",
                    "message": (
                        f"Used local analysis \u2022 "
                        f"{len(local_skills)} skills found"
                    ),
                    "tools_used": [
                        {"tool": "Resume Parser", "description": "Extracted text and identified key sections from your resume"},
                        {"tool": "Skill Matcher", "description": f"Matched {len(local_skills)} skills against our database of {len(SKILL_KEYWORDS)} technology categories"},
                        {"tool": "Experience Analyzer", "description": f"Identified {local_result.get('years_experience', 0)} years of experience and {local_result.get('current_level', 'unknown')} seniority level"},
                    ],
                }
            ],
        }
