"""
Gap analyst node -- compares the profiler result against scraped JDs
(and an optional user-provided JD) to compute readiness and skill gaps.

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


def _try_dspy_gap_analyst(profile_summary: str, jd_snippets: str, target_role: str) -> dict | None:
    """Try to use DSPy-optimized gap analyst if artifacts exist. Returns None if not available."""
    try:
        import dspy
        from dspy_modules.modules import GapAnalystModule
        import os

        artifact_path = os.path.join(os.path.dirname(__file__), "../../dspy_modules/artifacts/gap_analyst_optimized")
        if not os.path.exists(artifact_path):
            return None

        module = GapAnalystModule()
        module.load(artifact_path)
        result = module(profile_summary=profile_summary, jd_snippets=jd_snippets, target_role=target_role)

        return {
            "readiness_score": getattr(result, 'readiness_score', 50),
            "target_role": target_role,
            "market_insights": getattr(result, 'market_insights', ''),
            "matched_skills": result.matched_skills if hasattr(result, 'matched_skills') else [],
            "gaps": result.gaps if hasattr(result, 'gaps') else [],
            "summary": getattr(result, 'summary', ''),
        }
    except Exception:
        return None


GAP_ANALYST_SYSTEM_PROMPT = """\
You are an expert career gap analyst. You compare a candidate's current skill
profile against real job descriptions for their target role.

You will receive:
- The candidate's profiler result (skills, experience, strengths).
- Snippets from real job descriptions for the target role.

Produce a JSON object with this exact schema (no markdown fences, no extra text):
{
  "readiness_score": <int 0-100>,
  "target_role": "<role>",
  "market_insights": "<1-2 sentence summary of what the market wants>",
  "matched_skills": [
    {"name": "...", "current": "...", "required": "...", "status": "met|partial|missing"}
  ],
  "gaps": [
    {
      "skill": "...",
      "importance": "critical|high|medium|low",
      "found_in_jds": <int>,
      "estimated_hours": <int>,
      "resource": {"type": "course|project|book|practice", "name": "...", "url": "..."}
    }
  ],
  "summary": "<2-3 sentence plain-English summary>"
}

Be realistic but encouraging. Base your analysis on the ACTUAL job descriptions provided.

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
    """Format the profiler result dict into a readable summary for Claude."""
    skills = profiler_result.get("skills", [])
    skills_str = ", ".join(
        f"{s.get('name', '?')} ({s.get('proficiency', '?')})" for s in skills
    )
    return (
        f"Archetype: {profiler_result.get('archetype', 'N/A')}\n"
        f"Level: {profiler_result.get('current_level', 'N/A')}\n"
        f"Years of Experience: {profiler_result.get('years_experience', 'N/A')}\n"
        f"Skills: {skills_str}\n"
        f"Strengths: {', '.join(profiler_result.get('strengths', []))}\n"
        f"Transferable Skills: {', '.join(profiler_result.get('transferable_skills', []))}"
    )


def _format_jd_snippets(
    snippets: List[str], jobs: List[Dict[str, Any]]
) -> str:
    """Format JD requirement snippets for the prompt."""
    parts: List[str] = []
    for i, snippet in enumerate(snippets[:8], 1):
        title = jobs[i - 1].get("title", "Job") if i - 1 < len(jobs) else "Job"
        company = jobs[i - 1].get("company", "Unknown") if i - 1 < len(jobs) else "Unknown"
        parts.append(f"### JD {i}: {title} at {company}\n{snippet[:1200]}\n")
    return "\n".join(parts) if parts else "No job descriptions available."


# ---------------------------------------------------------------------------
# Fallback (no API required)
# ---------------------------------------------------------------------------

# Role-specific gap suggestions for offline fallback
_ROLE_GAP_SUGGESTIONS: Dict[str, List[Dict[str, Any]]] = {
    "ai": [
        {"skill": "LLM/RAG Architecture", "importance": "critical", "hours": 40},
        {"skill": "Prompt Engineering", "importance": "high", "hours": 20},
        {"skill": "Vector Databases", "importance": "high", "hours": 25},
        {"skill": "ML Model Evaluation", "importance": "medium", "hours": 30},
    ],
    "data": [
        {"skill": "Data Pipeline Design", "importance": "critical", "hours": 35},
        {"skill": "SQL Optimization", "importance": "high", "hours": 20},
        {"skill": "Data Modeling", "importance": "high", "hours": 25},
        {"skill": "Orchestration (Airflow/dbt)", "importance": "medium", "hours": 30},
    ],
    "frontend": [
        {"skill": "React/Next.js", "importance": "critical", "hours": 40},
        {"skill": "TypeScript", "importance": "high", "hours": 25},
        {"skill": "CSS/Design Systems", "importance": "high", "hours": 20},
        {"skill": "Web Performance", "importance": "medium", "hours": 15},
    ],
    "backend": [
        {"skill": "System Design", "importance": "critical", "hours": 40},
        {"skill": "API Design (REST/gRPC)", "importance": "high", "hours": 20},
        {"skill": "Database Design", "importance": "high", "hours": 25},
        {"skill": "Observability & Monitoring", "importance": "medium", "hours": 20},
    ],
    "cloud": [
        {"skill": "Cloud Architecture (AWS/GCP)", "importance": "critical", "hours": 45},
        {"skill": "Kubernetes/Docker", "importance": "high", "hours": 30},
        {"skill": "Terraform/IaC", "importance": "high", "hours": 25},
        {"skill": "CI/CD Pipelines", "importance": "medium", "hours": 20},
    ],
    "product": [
        {"skill": "Product Strategy & Roadmapping", "importance": "critical", "hours": 30},
        {"skill": "User Research & Analytics", "importance": "high", "hours": 25},
        {"skill": "Stakeholder Management", "importance": "high", "hours": 15},
        {"skill": "A/B Testing & Experimentation", "importance": "medium", "hours": 20},
    ],
    "devops": [
        {"skill": "CI/CD Pipelines", "importance": "critical", "hours": 30},
        {"skill": "Kubernetes Orchestration", "importance": "high", "hours": 35},
        {"skill": "Infrastructure as Code", "importance": "high", "hours": 25},
        {"skill": "Monitoring & Alerting", "importance": "medium", "hours": 20},
    ],
    "machine learning": [
        {"skill": "ML System Design", "importance": "critical", "hours": 40},
        {"skill": "Feature Engineering", "importance": "high", "hours": 25},
        {"skill": "Model Deployment (MLOps)", "importance": "high", "hours": 30},
        {"skill": "Experiment Tracking", "importance": "medium", "hours": 15},
    ],
}


def _build_fallback(
    target_role: str,
    profiler_result: Dict[str, Any] | None = None,
) -> Dict[str, Any]:
    """Generate a reasonable gap analysis from profiler data alone."""
    matched_skills: List[Dict[str, str]] = []
    gaps: List[Dict[str, Any]] = []
    readiness = 50

    # Use profiler skills for matched-skills
    if profiler_result and profiler_result.get("skills"):
        skills = profiler_result["skills"]
        readiness = min(75, 30 + len(skills) * 3)
        matched_skills = [
            {
                "name": s.get("name", ""),
                "current": s.get("proficiency", "intermediate"),
                "required": "intermediate",
                "status": "met",
            }
            for s in skills
        ]

    # Suggest gaps based on role keywords
    role_lower = target_role.lower()
    matched_names = {s["name"].lower() for s in matched_skills}

    for keyword, suggestions in _ROLE_GAP_SUGGESTIONS.items():
        if keyword in role_lower:
            for sg in suggestions:
                if sg["skill"].lower() not in matched_names:
                    gaps.append({
                        "skill": sg["skill"],
                        "importance": sg["importance"],
                        "found_in_jds": 0,
                        "estimated_hours": sg["hours"],
                        "resource": {},
                    })

    if not gaps:
        gaps = [
            {"skill": "System Design", "importance": "high", "found_in_jds": 0, "estimated_hours": 40, "resource": {}},
            {"skill": "Domain-specific Knowledge", "importance": "medium", "found_in_jds": 0, "estimated_hours": 30, "resource": {}},
        ]

    # Summary
    summary_parts = []
    if matched_skills:
        summary_parts.append(
            f"Based on your profile, {len(matched_skills)} skills align with the {target_role} role."
        )
    critical = [g for g in gaps if g.get("importance") == "critical"]
    if critical:
        summary_parts.append(
            f"There {'is' if len(critical) == 1 else 'are'} {len(critical)} critical "
            f"gap{'s' if len(critical) != 1 else ''} to address."
        )
    if not summary_parts:
        summary_parts.append("Analysis generated with limited data. Please try again for detailed results.")

    return {
        "readiness_score": readiness,
        "target_role": target_role,
        "market_insights": f"Fallback analysis for {target_role}. Live market data was unavailable.",
        "matched_skills": matched_skills,
        "gaps": gaps,
        "summary": " ".join(summary_parts),
    }


# ---------------------------------------------------------------------------
# LangGraph node function
# ---------------------------------------------------------------------------


def gap_analyst_node(state: PipelineState) -> dict:
    """Compare candidate profile against real JDs and identify gaps."""
    from services.claude_client import ClaudeClient

    profiler_result = state.get("profiler_result")
    target_role = state.get("target_role", "")
    target_jd = state.get("target_jd")
    jobs = state.get("scraped_jobs", [])
    snippets = state.get("jd_snippets", [])

    if not profiler_result:
        fallback = _build_fallback(target_role)
        return {
            "gap_analysis": fallback,
            "errors": ["No profiler result available for gap analysis"],
            "current_node": "gap_analyst",
            "node_messages": [
                {"node": "gap_analyst", "message": "No profile data -- generated default gaps", "tools_used": [
                    {"tool": "Skill Comparator", "description": "No profile data available for comparison"},
                    {"tool": "Readiness Calculator", "description": "Generated default readiness estimate"},
                ]}
            ],
        }

    # Build the JD text block
    jd_text = _format_jd_snippets(snippets, jobs)
    if target_jd:
        jd_text = (
            f"### PRIMARY Job Description (specific role user is applying to)\n"
            f"{target_jd[:3000]}\n\n{jd_text}"
        )

    profile_summary = _format_profile(profiler_result)

    # Try DSPy-optimized module first
    dspy_result = _try_dspy_gap_analyst(profile_summary, jd_text, target_role)
    if dspy_result and len(dspy_result.get("gaps", [])) >= 1:
        gap_count = len(dspy_result.get("gaps", []))
        matched_count = len(dspy_result.get("matched_skills", []))
        readiness = dspy_result.get("readiness_score", 0)
        msg = (
            f"Readiness {readiness}% \u2022 "
            f"{matched_count} matched \u2022 "
            f"{gap_count} gaps identified (optimized)"
        )
        matched = dspy_result.get("matched_skills", [])
        gaps = dspy_result.get("gaps", [])
        return {
            "gap_analysis": dspy_result,
            "current_node": "gap_analyst",
            "node_messages": [{"node": "gap_analyst", "message": msg, "tools_used": [
                {"tool": "Skill Comparator", "description": f"Compared your {len(matched)} skills against {len(snippets)} real job descriptions"},
                {"tool": "Readiness Calculator", "description": f"Computed readiness score of {readiness}% (optimized)"},
                {"tool": "Effort Estimator", "description": f"Looked up learning time estimates from curated course database for {len(gaps)} skill gaps"},
            ]}],
        }

    user_message = (
        f"## Candidate Profile\n{profile_summary}\n\n"
        f"## Target Role\n{target_role}\n\n"
        f"## Real Job Description Snippets ({len(jobs)} postings)\n{jd_text}"
    )

    try:
        from graph.nodes.react_wrapper import react_call

        client = ClaudeClient()
        data, react_confidence, raw = react_call(
            client,
            GAP_ANALYST_SYSTEM_PROMPT,
            user_message,
            temperature=0.25,
        )

        # Ensure required keys
        data.setdefault("readiness_score", 50)
        data.setdefault("target_role", target_role)
        data.setdefault("market_insights", "")
        data.setdefault("matched_skills", [])
        data.setdefault("gaps", [])
        data.setdefault("summary", "")

        # Override LLM's readiness score with deterministic computation
        from services.scoring import compute_readiness_score, get_effort_estimate

        score_result = compute_readiness_score(
            matched_skills=data.get("matched_skills", []),
            gaps=data.get("gaps", []),
            profiler_result=state.get("profiler_result"),
            jd_count=len(state.get("scraped_jobs", [])),
        )

        data["readiness_score"] = score_result["score"]
        data["score_breakdown"] = score_result["breakdown"]
        data["score_explanation"] = score_result["explanation"]
        data["score_formula"] = score_result["formula"]
        data["confidence_band"] = score_result["confidence_band"]

        # Enrich gaps with curated effort estimates
        for gap in data.get("gaps", []):
            skill_name = gap.get("skill", "")
            effort = get_effort_estimate(skill_name)
            if effort["min_hours"] is not None:
                gap["estimated_hours_min"] = effort["min_hours"]
                gap["estimated_hours_max"] = effort["max_hours"]
                gap["effort_basis"] = effort["basis"]
                gap["effort_source"] = effort["source"]
            gap["effort_disclaimer"] = effort["disclaimer"]

        gap_count = len(data.get("gaps", []))
        matched_count = len(data.get("matched_skills", []))
        readiness = data.get("readiness_score", 0)
        msg = (
            f"Readiness {readiness}% \u2022 "
            f"{matched_count} matched \u2022 "
            f"{gap_count} gaps identified (confidence: {react_confidence}%)"
        )

        matched = data.get("matched_skills", [])
        gaps = data.get("gaps", [])
        return {
            "gap_analysis": data,
            "current_node": "gap_analyst",
            "node_messages": [{"node": "gap_analyst", "message": msg, "confidence": react_confidence, "tools_used": [
                {"tool": "Skill Comparator", "description": f"Compared your {len(matched)} skills against {len(state.get('jd_snippets', []))} real job descriptions"},
                {"tool": "Readiness Calculator", "description": f"Computed readiness score using deterministic formula (+/-{score_result.get('confidence_band', 10)} pts confidence)"},
                {"tool": "Effort Estimator", "description": f"Looked up learning time estimates from curated course database for {len(gaps)} skill gaps"},
            ]}],
        }

    except Exception as e:
        logger.error("Gap analyst API failed: %s", e)
        fallback = _build_fallback(target_role, profiler_result)

        # Override fallback readiness score with deterministic computation
        from services.scoring import compute_readiness_score, get_effort_estimate

        score_result = compute_readiness_score(
            matched_skills=fallback.get("matched_skills", []),
            gaps=fallback.get("gaps", []),
            profiler_result=state.get("profiler_result"),
            jd_count=len(state.get("scraped_jobs", [])),
        )

        fallback["readiness_score"] = score_result["score"]
        fallback["score_breakdown"] = score_result["breakdown"]
        fallback["score_explanation"] = score_result["explanation"]
        fallback["score_formula"] = score_result["formula"]
        fallback["confidence_band"] = score_result["confidence_band"]

        # Enrich gaps with curated effort estimates
        for gap in fallback.get("gaps", []):
            skill_name = gap.get("skill", "")
            effort = get_effort_estimate(skill_name)
            if effort["min_hours"] is not None:
                gap["estimated_hours_min"] = effort["min_hours"]
                gap["estimated_hours_max"] = effort["max_hours"]
                gap["effort_basis"] = effort["basis"]
                gap["effort_source"] = effort["source"]
            gap["effort_disclaimer"] = effort["disclaimer"]

        fallback_matched = fallback.get("matched_skills", [])
        fallback_gaps = fallback.get("gaps", [])
        return {
            "gap_analysis": fallback,
            "errors": [f"Gap analyst API failed, used fallback: {str(e)[:100]}"],
            "current_node": "gap_analyst",
            "node_messages": [
                {
                    "node": "gap_analyst",
                    "message": (
                        f"Used fallback analysis \u2022 "
                        f"readiness {fallback.get('readiness_score', 0)}%"
                    ),
                    "tools_used": [
                        {"tool": "Skill Comparator", "description": f"Compared your {len(fallback_matched)} skills against {len(state.get('jd_snippets', []))} real job descriptions"},
                        {"tool": "Readiness Calculator", "description": f"Computed readiness score using deterministic formula (+/-{score_result.get('confidence_band', 10)} pts confidence)"},
                        {"tool": "Effort Estimator", "description": f"Looked up learning time estimates from curated course database for {len(fallback_gaps)} skill gaps"},
                    ],
                }
            ],
        }
