"""
Deterministic readiness scoring.
AI identifies skills and gaps; math does the scoring.
Every score is auditable with a visible breakdown.
"""

import json
import os
import logging
from typing import List, Dict, Any, Optional

logger = logging.getLogger(__name__)

# Load effort reference
_effort_ref = None
def _get_effort_reference():
    global _effort_ref
    if _effort_ref is None:
        path = os.path.join(os.path.dirname(__file__), "../data/skill_effort_reference.json")
        try:
            with open(path) as f:
                _effort_ref = json.load(f)
        except Exception:
            _effort_ref = {}
    return _effort_ref


def compute_readiness_score(
    matched_skills: List[Dict],
    gaps: List[Dict],
    profiler_result: Optional[Dict] = None,
    jd_count: int = 0,
) -> Dict[str, Any]:
    """
    Compute readiness score deterministically with full breakdown.
    Returns: {score, confidence_band, breakdown, explanation}
    """
    total_skills = len(matched_skills) + len(gaps)
    if total_skills == 0:
        return {
            "score": 50,
            "confidence_band": 15,
            "breakdown": {"skill_match_ratio": 0.5, "critical_gap_penalty": 0, "experience_bonus": 0, "jd_coverage_bonus": 0},
            "explanation": "Not enough data to compute an accurate score.",
        }

    # 1. Skill match ratio (65% weight)
    skill_match_ratio = len(matched_skills) / total_skills
    skill_component = skill_match_ratio * 65

    # 2. Critical gap penalty (up to -15 points)
    critical_gaps = sum(1 for g in gaps if g.get("importance", "").lower() == "critical")
    critical_penalty = min(critical_gaps * 5, 15)

    # 3. Experience/level bonus (up to +10)
    level = (profiler_result or {}).get("current_level", "")
    experience_bonus = {"senior": 6, "staff": 8, "principal": 10}.get(level, {"mid": 3, "junior": 0}.get(level, 2))

    # 4. JD coverage bonus (up to +5) — having real JD data increases confidence
    jd_bonus = min(jd_count * 0.5, 5)

    # Compute raw score
    raw_score = skill_component - critical_penalty + experience_bonus + jd_bonus
    score = max(0, min(100, round(raw_score)))

    # Confidence band: narrows with more data
    confidence_band = max(3, 15 - jd_count)

    explanation_parts = []
    explanation_parts.append(f"Skills match: {len(matched_skills)}/{total_skills} required skills ({skill_match_ratio:.0%})")
    if critical_gaps > 0:
        explanation_parts.append(f"Critical gaps: {critical_gaps} critical skill{'s' if critical_gaps > 1 else ''} missing (-{critical_penalty} points)")
    if experience_bonus > 0:
        explanation_parts.append(f"Experience bonus: {level} level (+{experience_bonus} points)")
    if jd_bonus > 0:
        explanation_parts.append(f"JD coverage: Based on {jd_count} real job postings (+{jd_bonus:.0f} points)")

    return {
        "score": score,
        "confidence_band": confidence_band,
        "breakdown": {
            "skill_match": {"value": round(skill_component, 1), "detail": f"{len(matched_skills)}/{total_skills} skills matched"},
            "critical_penalty": {"value": -critical_penalty, "detail": f"{critical_gaps} critical gaps"},
            "experience_bonus": {"value": experience_bonus, "detail": f"{level} level" if level else "unknown level"},
            "jd_coverage": {"value": round(jd_bonus, 1), "detail": f"{jd_count} job postings analyzed"},
        },
        "explanation": " | ".join(explanation_parts),
        "formula": "score = (matched/total × 65) - (critical_gaps × 5) + experience_bonus + jd_bonus",
    }


def get_effort_estimate(skill_name: str) -> Dict[str, Any]:
    """Look up curated effort range for a skill. Returns range, not a point estimate."""
    ref = _get_effort_reference()

    # Normalize skill name for lookup
    key = skill_name.lower().replace(" ", "_").replace("-", "_")
    # Try exact match, then partial
    entry = ref.get(key)
    if not entry:
        for k, v in ref.items():
            if k in key or key in k:
                entry = v
                break

    if entry:
        return {
            "min_hours": entry["min_hours"],
            "max_hours": entry["max_hours"],
            "basis": entry["basis"],
            "source": "curated reference",
            "disclaimer": "Actual time varies based on your background and learning style.",
        }

    # No reference — return honest unknown
    return {
        "min_hours": None,
        "max_hours": None,
        "basis": None,
        "source": "ai_estimate",
        "disclaimer": "This is an AI estimate. Actual time may vary significantly.",
    }
