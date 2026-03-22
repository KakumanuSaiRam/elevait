"""
Profiler validator node -- checks and corrects the profiler output for
quality and consistency before downstream nodes consume it.
"""

import logging
from graph.state import PipelineState

logger = logging.getLogger(__name__)


def profiler_validator_node(state: PipelineState) -> dict:
    """Validate profiler output quality and auto-correct common issues."""
    result = state.get("profiler_result")
    confidence = state.get("profiler_confidence", 0.0)

    if not result:
        return {
            "profiler_confidence": 0.0,
            "current_node": "profiler_validator",
            "node_messages": [
                {"node": "profiler_validator", "message": "No profile data to validate"}
            ],
        }

    issues: list[str] = []

    # ── Skill count check ─────────────────────────────────────────────────
    skills = result.get("skills", [])
    if len(skills) < 3:
        issues.append("Too few skills extracted")
        confidence = min(confidence, 0.2)

    # ── Years of experience sanity clamp ──────────────────────────────────
    years = result.get("years_experience", 0)
    if not isinstance(years, (int, float)):
        try:
            years = int(years)
        except (ValueError, TypeError):
            years = 0
        result["years_experience"] = years
        issues.append(f"Corrected non-numeric years_experience to {years}")
    elif not (0 <= years <= 50):
        corrected = max(0, min(50, years))
        result["years_experience"] = corrected
        issues.append(f"Corrected years_experience from {years} to {corrected}")

    # ── Current level validation ──────────────────────────────────────────
    level = result.get("current_level", "")
    valid_levels = ("junior", "mid", "senior", "staff", "principal")
    if level not in valid_levels:
        # Infer from years of experience
        y = result.get("years_experience", 0)
        if y < 2:
            result["current_level"] = "junior"
        elif y < 5:
            result["current_level"] = "mid"
        elif y < 8:
            result["current_level"] = "senior"
        elif y < 12:
            result["current_level"] = "staff"
        else:
            result["current_level"] = "principal"
        issues.append(f"Corrected current_level from '{level}' to '{result['current_level']}'")

    # ── Archetype fallback ────────────────────────────────────────────────
    if not result.get("archetype"):
        result["archetype"] = "General Professional"
        issues.append("Set missing archetype to 'General Professional'")

    # ── Ensure strengths is a list ────────────────────────────────────────
    strengths = result.get("strengths")
    if not isinstance(strengths, list):
        result["strengths"] = []
        issues.append("Reset non-list strengths to empty list")

    # ── Ensure transferable_skills is a list ──────────────────────────────
    transferable = result.get("transferable_skills")
    if not isinstance(transferable, list):
        result["transferable_skills"] = []
        issues.append("Reset non-list transferable_skills to empty list")

    # ── Build message ─────────────────────────────────────────────────────
    if issues:
        msg = f"Corrected {len(issues)} issue(s): {'; '.join(issues)}"
        logger.info("Profiler validator: %s", msg)
    else:
        msg = "Profile validated successfully"

    return {
        "profiler_result": result,
        "profiler_confidence": confidence,
        "current_node": "profiler_validator",
        "node_messages": [{"node": "profiler_validator", "message": msg}],
    }
