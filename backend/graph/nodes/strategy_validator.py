"""
Strategy validator node -- checks that the generated strategy is internally
consistent and meets minimum quality thresholds.
"""

import logging
from typing import Dict, Any, List

from graph.state import PipelineState

logger = logging.getLogger(__name__)


def strategy_validator_node(state: PipelineState) -> dict:
    """Validate strategy quality and flag issues for potential retry."""
    strategy = state.get("strategy")
    gap_analysis = state.get("gap_analysis")

    if not strategy:
        return {
            "strategy_valid": False,
            "current_node": "strategy_validator",
            "node_messages": [
                {"node": "strategy_validator", "message": "No strategy data to validate"}
            ],
        }

    issues: List[str] = []
    corrected = False

    # ── 1. Check phases ───────────────────────────────────────────────────
    phases = strategy.get("phases", [])
    if not phases:
        issues.append("Strategy has no phases")

    # ── 2. Check total task hours > 0 ─────────────────────────────────────
    total_hours = 0
    for phase in phases:
        tasks = phase.get("tasks", [])
        if not tasks:
            issues.append(f"Phase '{phase.get('name', 'unnamed')}' has no tasks")
        for task in tasks:
            h = task.get("hours", 0)
            if not isinstance(h, (int, float)):
                try:
                    h = int(h)
                    task["hours"] = h
                    corrected = True
                except (ValueError, TypeError):
                    h = 0
                    task["hours"] = 0
                    corrected = True
            total_hours += h

    if total_hours == 0 and phases:
        issues.append("Total task hours sum to zero")

    # ── 3. Check weekly_hours_needed is in sane range ─────────────────────
    weekly = strategy.get("weekly_hours_needed", 0)
    if not isinstance(weekly, (int, float)):
        try:
            weekly = int(weekly)
        except (ValueError, TypeError):
            weekly = 15
        strategy["weekly_hours_needed"] = weekly
        corrected = True

    if weekly < 5:
        strategy["weekly_hours_needed"] = 10
        issues.append(f"Corrected weekly_hours from {weekly} to 10 (minimum)")
        corrected = True
    elif weekly > 40:
        strategy["weekly_hours_needed"] = 25
        issues.append(f"Corrected weekly_hours from {weekly} to 25 (capped)")
        corrected = True

    # ── 4. Check priority_stack relates to gaps ───────────────────────────
    priority_stack = strategy.get("priority_stack", [])
    if not priority_stack and gap_analysis:
        gaps = gap_analysis.get("gaps", [])
        if gaps:
            # Auto-populate priority stack from gap skills
            strategy["priority_stack"] = [
                g.get("skill", "") for g in gaps if g.get("skill")
            ]
            issues.append("Auto-populated empty priority_stack from gaps")
            corrected = True

    # ── 5. Check portfolio_projects type ──────────────────────────────────
    projects = strategy.get("portfolio_projects")
    if not isinstance(projects, list):
        strategy["portfolio_projects"] = []
        corrected = True
        issues.append("Reset non-list portfolio_projects to empty list")

    # ── 6. Check skip_list type ───────────────────────────────────────────
    skip = strategy.get("skip_list")
    if not isinstance(skip, list):
        strategy["skip_list"] = []
        corrected = True
        issues.append("Reset non-list skip_list to empty list")

    # ── Determine validity ────────────────────────────────────────────────
    # Critical failures that warrant a retry:
    critical_issues = [i for i in issues if "no phases" in i.lower() or "zero" in i.lower()]
    strategy_valid = len(critical_issues) == 0

    if issues:
        msg = f"{'Valid' if strategy_valid else 'Invalid'} \u2022 {len(issues)} issue(s): {'; '.join(issues)}"
        logger.info("Strategy validator: %s", msg)
    else:
        msg = "Strategy validated successfully"

    result: Dict[str, Any] = {
        "strategy_valid": strategy_valid,
        "current_node": "strategy_validator",
        "node_messages": [{"node": "strategy_validator", "message": msg}],
    }

    if corrected:
        result["strategy"] = strategy

    return result
