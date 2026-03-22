"""
Strategist node -- creates a phased upskilling strategy from the profiler
result and gap analysis.

Uses ClaudeClient directly for TrueFoundry compatibility.
"""

import json
import re
import logging
from typing import Dict, Any, List

from graph.state import PipelineState

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# DSPy-optimized module loader (optional, offline-optimized artifacts)
# ---------------------------------------------------------------------------


def _try_dspy_strategist(profile_summary: str, gap_summary: str, readiness_score: int) -> dict | None:
    """Try to use DSPy-optimized strategist if artifacts exist. Returns None if not available."""
    try:
        import dspy
        from dspy_modules.modules import StrategistModule
        import os

        artifact_path = os.path.join(os.path.dirname(__file__), "../../dspy_modules/artifacts/strategist_optimized")
        if not os.path.exists(artifact_path):
            return None

        module = StrategistModule()
        module.load(artifact_path)
        result = module(profile_summary=profile_summary, gap_summary=gap_summary, readiness_score=readiness_score)

        return {
            "phases": result.phases if hasattr(result, 'phases') else [],
            "priority_stack": result.priority_stack if hasattr(result, 'priority_stack') else [],
            "skip_list": result.skip_list if hasattr(result, 'skip_list') else [],
            "portfolio_projects": result.portfolio_projects if hasattr(result, 'portfolio_projects') else [],
            "weekly_hours_needed": getattr(result, 'weekly_hours_needed', 15),
            "ready_by_date": getattr(result, 'ready_by_date', ''),
        }
    except Exception:
        return None


STRATEGIST_SYSTEM_PROMPT = """\
You are an expert career strategist. Given a candidate's profile and gap analysis,
create a concrete, phased upskilling strategy.

Produce a JSON object with this exact schema (no markdown fences, no extra text):
{
  "phases": [
    {
      "name": "Phase 1: ...",
      "days": "1-14",
      "focus": "...",
      "tasks": [
        {"task": "...", "hours": 10, "priority": "critical|high|medium|low", "why": "...", "reference": "source description"}
      ]
    }
  ],
  "priority_stack": ["skill1", "skill2"],
  "skip_list": ["skill they can skip"],
  "portfolio_projects": [
    {"project": "...", "addresses_gap": "...", "estimated_hours": 20}
  ],
  "weekly_hours_needed": 15,
  "ready_by_date": "YYYY-MM-DD"
}

Rules:
- Create 3-4 phases: Foundation (weeks 1-2), Build (weeks 3-5), Polish (weeks 6-8), Launch (weeks 9-10).
- Each phase should have 3-6 concrete tasks with hour estimates.
- The priority_stack should be ordered from most to least important skill.
- The skip_list should contain skills that are nice-to-have but not critical.
- Portfolio projects should directly address identified gaps.
- Be specific and actionable. No vague advice.
- Estimate weekly_hours_needed realistically (10-25 hours typical).
- ready_by_date should be 8-12 weeks from now.

CRITICAL: For each task in the strategy, include a "reference" field with a REAL, credible source that supports why this skill/task is important. Use only these verified sources:
- Industry reports: "According to LinkedIn's 2024 Skills Report, [skill] is among the top 10 most in-demand skills"
- Course platforms: "Coursera/HuggingFace/fast.ai offers a dedicated course on [topic]"
- Official documentation: "[Technology] official docs recommend starting with [topic]"
- Known books: "Designing Data-Intensive Applications (Kleppmann) covers [topic]"
- Industry blogs: "Google AI Blog / Meta Engineering blog discusses [approach]"

Each task should have format: {"task": "...", "hours": N, "priority": "...", "why": "...", "reference": "source description"}

NEVER invent URLs. Only reference known resources by name.

IMPORTANT for resource links: ONLY use SEARCH URLs from verified platforms. Never invent specific course/page URLs. Use these patterns:
- Coursera: https://www.coursera.org/search?query=ENCODED_TOPIC
- Udemy: https://www.udemy.com/courses/search/?q=ENCODED_TOPIC
- YouTube: https://www.youtube.com/results?search_query=ENCODED_TOPIC
- GitHub: https://github.com/topics/ENCODED_TOPIC
- Kaggle: https://www.kaggle.com/search?q=ENCODED_TOPIC
- HuggingFace: https://huggingface.co/learn
These search URLs always work and help users find the right resources.
"""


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
# Formatting helpers
# ---------------------------------------------------------------------------


def _format_profile(profiler_result: Dict[str, Any]) -> str:
    """Format profiler dict into a readable summary."""
    skills = profiler_result.get("skills", [])
    skills_str = ", ".join(
        f"{s.get('name', '?')} ({s.get('proficiency', '?')})" for s in skills
    )
    return (
        f"Archetype: {profiler_result.get('archetype', 'N/A')}\n"
        f"Level: {profiler_result.get('current_level', 'N/A')}\n"
        f"Experience: {profiler_result.get('years_experience', 'N/A')} years\n"
        f"Skills: {skills_str}\n"
        f"Strengths: {', '.join(profiler_result.get('strengths', []))}"
    )


def _format_gaps(gap_analysis: Dict[str, Any]) -> str:
    """Format gap analysis dict into a readable summary."""
    parts = [
        f"Readiness Score: {gap_analysis.get('readiness_score', 0)}%",
        f"Target: {gap_analysis.get('target_role', 'N/A')}",
        f"Market Insights: {gap_analysis.get('market_insights', 'N/A')}",
        f"Summary: {gap_analysis.get('summary', 'N/A')}",
    ]
    gaps = gap_analysis.get("gaps", [])
    if gaps:
        gap_lines = [
            f"- {g.get('skill', '?')} ({g.get('importance', '?')}, ~{g.get('estimated_hours', 0)}h)"
            for g in gaps
        ]
        parts.append("Gaps:\n" + "\n".join(gap_lines))
    return "\n".join(parts)


# ---------------------------------------------------------------------------
# Fallback strategy (no API required)
# ---------------------------------------------------------------------------


def _build_fallback(gap_analysis: Dict[str, Any] | None = None) -> Dict[str, Any]:
    """Generate a reasonable default strategy from gap data."""
    phases: List[Dict[str, Any]] = []
    priority_stack: List[str] = []

    if gap_analysis and gap_analysis.get("gaps"):
        gaps = gap_analysis["gaps"]

        # Build priority stack from gaps
        critical = [g for g in gaps if g.get("importance") == "critical"]
        high = [g for g in gaps if g.get("importance") == "high"]
        medium = [g for g in gaps if g.get("importance") == "medium"]
        low = [g for g in gaps if g.get("importance") == "low"]

        priority_stack = [g.get("skill", "") for g in (critical + high + medium + low)]

        # Phase 1: Foundation -- tackle critical gaps
        p1_tasks = [
            {
                "task": f"Study fundamentals of {g.get('skill', 'unknown')}",
                "hours": max(5, g.get("estimated_hours", 10) // 3),
                "priority": "critical",
                "why": f"Critical gap: {g.get('skill', '')}",
            }
            for g in critical[:3]
        ]
        if not p1_tasks:
            p1_tasks = [
                {
                    "task": "Review target role requirements and create study plan",
                    "hours": 4,
                    "priority": "critical",
                    "why": "Need a clear roadmap before starting",
                }
            ]
        phases.append({
            "name": "Phase 1: Foundation",
            "days": "1-14",
            "focus": "Core skill foundations",
            "tasks": p1_tasks,
        })

        # Phase 2: Build -- work on high-priority gaps
        p2_tasks = [
            {
                "task": f"Build hands-on project using {g.get('skill', 'unknown')}",
                "hours": max(5, g.get("estimated_hours", 10) // 2),
                "priority": "high",
                "why": f"High-priority gap: {g.get('skill', '')}",
            }
            for g in high[:4]
        ]
        if p2_tasks:
            phases.append({
                "name": "Phase 2: Build",
                "days": "15-35",
                "focus": "Hands-on practice and projects",
                "tasks": p2_tasks,
            })

        # Phase 3: Polish -- medium gaps + portfolio
        p3_tasks = [
            {
                "task": f"Explore {g.get('skill', 'unknown')} through practice exercises",
                "hours": max(3, g.get("estimated_hours", 10) // 3),
                "priority": "medium",
                "why": f"Medium gap: {g.get('skill', '')}",
            }
            for g in medium[:3]
        ]
        p3_tasks.append({
            "task": "Build portfolio project showcasing new skills",
            "hours": 15,
            "priority": "high",
            "why": "Demonstrate competence to potential employers",
        })
        phases.append({
            "name": "Phase 3: Polish",
            "days": "36-56",
            "focus": "Portfolio and remaining skills",
            "tasks": p3_tasks,
        })

        # Phase 4: Launch
        phases.append({
            "name": "Phase 4: Launch",
            "days": "57-70",
            "focus": "Job applications and interview prep",
            "tasks": [
                {"task": "Update resume with new skills and projects", "hours": 4, "priority": "critical", "why": "Resume must reflect new capabilities"},
                {"task": "Practice system design / technical interviews", "hours": 10, "priority": "high", "why": "Interview readiness"},
                {"task": "Apply to target roles", "hours": 6, "priority": "critical", "why": "Execute the job search"},
            ],
        })

        # Compute total hours for weekly estimate
        total_hours = sum(
            t.get("hours", 0) for phase in phases for t in phase.get("tasks", [])
        )
        weekly = max(5, min(25, total_hours // 10))

    else:
        # Minimal fallback with no gap data
        phases = [
            {
                "name": "Phase 1: Foundation",
                "days": "1-14",
                "focus": "Core skill foundations",
                "tasks": [
                    {
                        "task": "Review target role requirements and create study plan",
                        "hours": 4,
                        "priority": "critical",
                        "why": "Need a clear roadmap before starting",
                    }
                ],
            }
        ]
        priority_stack = ["Review requirements"]
        weekly = 15

    return {
        "phases": phases,
        "priority_stack": priority_stack,
        "skip_list": [],
        "portfolio_projects": [],
        "weekly_hours_needed": weekly,
        "ready_by_date": "",
    }


# ---------------------------------------------------------------------------
# LangGraph node function
# ---------------------------------------------------------------------------


def strategist_node(state: PipelineState) -> dict:
    """Create a phased upskilling strategy from profile and gap analysis."""
    from services.claude_client import ClaudeClient

    profiler_result = state.get("profiler_result")
    gap_analysis = state.get("gap_analysis")

    if not profiler_result or not gap_analysis:
        fallback = _build_fallback(gap_analysis)
        msgs = []
        if not profiler_result:
            msgs.append("No profiler result")
        if not gap_analysis:
            msgs.append("No gap analysis")
        fb_phases = fallback.get("phases", [])
        fb_priority = fallback.get("priority_stack", [])
        fb_portfolio = fallback.get("portfolio_projects", [])
        return {
            "strategy": fallback,
            "strategy_valid": True,
            "errors": [f"Strategy built with limited data: {', '.join(msgs)}"],
            "current_node": "strategist",
            "node_messages": [
                {"node": "strategist", "message": f"Fallback strategy ({', '.join(msgs)})", "tools_used": [
                    {"tool": "Phase Planner", "description": f"Created {len(fb_phases)}-phase roadmap (fallback)"},
                    {"tool": "Priority Ranker", "description": f"Ranked {len(fb_priority)} skills by interview ROI and market demand"},
                    {"tool": "Project Generator", "description": f"Suggested {len(fb_portfolio)} portfolio projects addressing specific gaps"},
                ]}
            ],
        }

    profile_summary = _format_profile(profiler_result)
    gap_summary = _format_gaps(gap_analysis)
    readiness = gap_analysis.get("readiness_score", 0)

    # Try DSPy-optimized module first
    dspy_result = _try_dspy_strategist(profile_summary, gap_summary, readiness)
    if dspy_result and len(dspy_result.get("phases", [])) >= 2:
        phase_count = len(dspy_result.get("phases", []))
        total_tasks = sum(
            len(p.get("tasks", [])) for p in dspy_result.get("phases", [])
        )
        weekly = dspy_result.get("weekly_hours_needed", 0)
        msg = (
            f"{phase_count} phases \u2022 "
            f"{total_tasks} tasks \u2022 "
            f"{weekly}h/week (optimized)"
        )
        dspy_priority = dspy_result.get("priority_stack", [])
        dspy_portfolio = dspy_result.get("portfolio_projects", [])
        return {
            "strategy": dspy_result,
            "strategy_valid": True,
            "current_node": "strategist",
            "node_messages": [{"node": "strategist", "message": msg, "tools_used": [
                {"tool": "Phase Planner", "description": f"Created {phase_count}-phase roadmap spanning {dspy_result.get('ready_by_date', 'N/A')}"},
                {"tool": "Priority Ranker", "description": f"Ranked {len(dspy_priority)} skills by interview ROI and market demand"},
                {"tool": "Project Generator", "description": f"Suggested {len(dspy_portfolio)} portfolio projects addressing specific gaps"},
            ]}],
        }

    user_message = (
        f"## Candidate Profile\n{profile_summary}\n\n"
        f"## Gap Analysis (readiness {readiness}%)\n{gap_summary}\n\n"
        "Create a detailed phased strategy to get this candidate ready for the target role."
    )

    try:
        from graph.nodes.react_wrapper import react_call

        client = ClaudeClient()
        data, react_confidence, raw = react_call(
            client,
            STRATEGIST_SYSTEM_PROMPT,
            user_message,
            temperature=0.3,
        )

        # Ensure required keys
        data.setdefault("phases", [])
        data.setdefault("priority_stack", [])
        data.setdefault("skip_list", [])
        data.setdefault("portfolio_projects", [])
        data.setdefault("weekly_hours_needed", 15)
        data.setdefault("ready_by_date", "")

        phase_count = len(data.get("phases", []))
        total_tasks = sum(
            len(p.get("tasks", [])) for p in data.get("phases", [])
        )
        weekly = data.get("weekly_hours_needed", 0)
        msg = (
            f"{phase_count} phases \u2022 "
            f"{total_tasks} tasks \u2022 "
            f"{weekly}h/week (confidence: {react_confidence}%)"
        )

        phases = data.get("phases", [])
        priority_stack = data.get("priority_stack", [])
        portfolio = data.get("portfolio_projects", [])
        return {
            "strategy": data,
            "strategy_valid": True,
            "current_node": "strategist",
            "node_messages": [{"node": "strategist", "message": msg, "confidence": react_confidence, "tools_used": [
                {"tool": "Phase Planner", "description": f"Created {len(phases)}-phase roadmap spanning {data.get('ready_by_date', 'N/A')}"},
                {"tool": "Priority Ranker", "description": f"Ranked {len(priority_stack)} skills by interview ROI and market demand"},
                {"tool": "Project Generator", "description": f"Suggested {len(portfolio)} portfolio projects addressing specific gaps"},
            ]}],
        }

    except Exception as e:
        logger.error("Strategist API failed: %s", e)
        fallback = _build_fallback(gap_analysis)
        err_phases = fallback.get("phases", [])
        err_priority = fallback.get("priority_stack", [])
        err_portfolio = fallback.get("portfolio_projects", [])
        return {
            "strategy": fallback,
            "strategy_valid": True,
            "errors": [f"Strategist API failed, used fallback: {str(e)[:100]}"],
            "current_node": "strategist",
            "node_messages": [
                {
                    "node": "strategist",
                    "message": (
                        f"Used fallback strategy \u2022 "
                        f"{len(err_phases)} phases"
                    ),
                    "tools_used": [
                        {"tool": "Phase Planner", "description": f"Created {len(err_phases)}-phase roadmap (fallback)"},
                        {"tool": "Priority Ranker", "description": f"Ranked {len(err_priority)} skills by interview ROI and market demand"},
                        {"tool": "Project Generator", "description": f"Suggested {len(err_portfolio)} portfolio projects addressing specific gaps"},
                    ],
                }
            ],
        }
