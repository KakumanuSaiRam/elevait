"""
Strategist Agent -- creates a phased learning strategy and supports follow-up chat.
"""

import json
import re
import logging
from typing import Optional, Dict, Any

from services.claude_client import ClaudeClient
from models.schemas import (
    ProfilerResult,
    GapAnalysis,
    Strategy,
    Phase,
    StrategyTask,
    PortfolioProject,
)

logger = logging.getLogger(__name__)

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
        {"task": "...", "hours": 10, "priority": "critical|high|medium|low", "why": "..."}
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

IMPORTANT for resource links: ONLY use SEARCH URLs from verified platforms. Never invent specific course/page URLs. Use these patterns:
- Coursera: https://www.coursera.org/search?query=ENCODED_TOPIC
- Udemy: https://www.udemy.com/courses/search/?q=ENCODED_TOPIC
- YouTube: https://www.youtube.com/results?search_query=ENCODED_TOPIC
- GitHub: https://github.com/topics/ENCODED_TOPIC
- Kaggle: https://www.kaggle.com/search?q=ENCODED_TOPIC
- HuggingFace: https://huggingface.co/learn
These search URLs always work and help users find the right resources.
"""

CHAT_SYSTEM_PROMPT = """\
You are a career strategy coach helping a candidate follow their upskilling plan.
You have access to their profile, gap analysis, and strategy.

Be specific, encouraging, and practical. If they ask to adjust the plan,
provide concrete updated advice.

When responding, you may optionally include updated JSON for the readiness score
or plan. If you do, wrap it in a code block with the label `json_update`:

```json_update
{"updated_readiness_score": 65, "reason": "..."}
```

Otherwise, just respond in plain text.
"""


def _extract_json(text: str) -> str:
    """Strip markdown code fences and leading/trailing non-JSON text."""
    text = re.sub(r"```(?:json)?\s*", "", text)
    text = re.sub(r"```", "", text)
    text = text.strip()

    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        text = text[start : end + 1]

    return text


class StrategistAgent:
    """Create and iterate on a phased career strategy."""

    def __init__(self, client: ClaudeClient):
        self.client = client

    def create_strategy(
        self,
        profiler_result: ProfilerResult,
        gap_analysis: GapAnalysis,
    ) -> Strategy:
        """Generate a full strategy from profile + gap analysis."""
        profile_summary = self._format_profile(profiler_result)
        gap_summary = self._format_gaps(gap_analysis)

        user_message = (
            f"## Candidate Profile\n{profile_summary}\n\n"
            f"## Gap Analysis (readiness {gap_analysis.readiness_score}%)\n{gap_summary}\n\n"
            "Create a detailed phased strategy to get this candidate ready for the target role."
        )

        try:
            raw = self.client.chat(
                system_prompt=STRATEGIST_SYSTEM_PROMPT,
                user_message=user_message,
                temperature=0.3,
                max_tokens=4096,
            )
            logger.debug("Strategist raw response length: %d", len(raw))
            return self._parse_response(raw)
        except Exception as exc:
            logger.error("StrategistAgent.create_strategy failed: %s", exc, exc_info=True)
            return self._fallback()

    def chat(
        self,
        message: str,
        context: Dict[str, Any],
    ) -> Dict[str, Any]:
        """
        Follow-up conversation about the strategy.
        Returns dict with 'response' text and optional 'updated_readiness_score' / 'updated_plan'.
        """
        # Build context summary for the model
        context_parts = []
        if context.get("profiler_result"):
            context_parts.append(f"Profile: {json.dumps(context['profiler_result'], default=str)[:1500]}")
        if context.get("gap_analysis"):
            context_parts.append(f"Gap Analysis: {json.dumps(context['gap_analysis'], default=str)[:1500]}")
        if context.get("strategy"):
            context_parts.append(f"Strategy: {json.dumps(context['strategy'], default=str)[:1500]}")

        context_text = "\n\n".join(context_parts) if context_parts else "No prior context available."

        user_message = (
            f"## Prior Analysis Context\n{context_text}\n\n"
            f"## User Message\n{message}"
        )

        try:
            raw = self.client.chat(
                system_prompt=CHAT_SYSTEM_PROMPT,
                user_message=user_message,
                temperature=0.4,
                max_tokens=2048,
            )

            result: Dict[str, Any] = {"response": raw}

            # Try to extract any json_update block
            update_match = re.search(r"```json_update\s*(\{.*?\})\s*```", raw, re.DOTALL)
            if update_match:
                try:
                    update_data = json.loads(update_match.group(1))
                    if "updated_readiness_score" in update_data:
                        result["updated_readiness_score"] = int(update_data["updated_readiness_score"])
                    # Remove the json block from the displayed response
                    result["response"] = raw.replace(update_match.group(0), "").strip()
                except (json.JSONDecodeError, ValueError):
                    pass

            return result

        except Exception as exc:
            logger.error("StrategistAgent.chat failed: %s", exc, exc_info=True)
            return {
                "response": "I'm having trouble processing your request right now. Please try again."
            }

    # ── response parsing ─────────────────────────────────────────────────

    def _parse_response(self, raw: str) -> Strategy:
        try:
            cleaned = _extract_json(raw)
            data = json.loads(cleaned)
        except json.JSONDecodeError as exc:
            logger.warning("Strategist JSON parse failed (%s), using fallback", exc)
            return self._fallback()

        try:
            phases = []
            for p in data.get("phases", []):
                tasks = [
                    StrategyTask(
                        task=t.get("task", ""),
                        hours=int(t.get("hours", 0)),
                        priority=t.get("priority", ""),
                        why=t.get("why", ""),
                    )
                    for t in p.get("tasks", [])
                ]
                phases.append(
                    Phase(
                        name=p.get("name", ""),
                        days=str(p.get("days", "")),
                        focus=p.get("focus", ""),
                        tasks=tasks,
                    )
                )

            portfolio = [
                PortfolioProject(
                    project=pp.get("project", ""),
                    addresses_gap=pp.get("addresses_gap", ""),
                    estimated_hours=int(pp.get("estimated_hours", 0)),
                )
                for pp in data.get("portfolio_projects", [])
            ]

            return Strategy(
                phases=phases,
                priority_stack=data.get("priority_stack", []),
                skip_list=data.get("skip_list", []),
                portfolio_projects=portfolio,
                weekly_hours_needed=int(data.get("weekly_hours_needed", 15)),
                ready_by_date=data.get("ready_by_date", ""),
            )
        except Exception as exc:
            logger.warning("Strategy construction failed: %s", exc)
            return self._fallback()

    # ── helpers ──────────────────────────────────────────────────────────

    @staticmethod
    def _format_profile(pr: ProfilerResult) -> str:
        skills_str = ", ".join(f"{s.name} ({s.proficiency})" for s in pr.skills)
        return (
            f"Archetype: {pr.archetype}\n"
            f"Level: {pr.current_level}\n"
            f"Experience: {pr.years_experience} years\n"
            f"Skills: {skills_str}\n"
            f"Strengths: {', '.join(pr.strengths)}"
        )

    @staticmethod
    def _format_gaps(ga: GapAnalysis) -> str:
        parts = [
            f"Readiness Score: {ga.readiness_score}%",
            f"Target: {ga.target_role}",
            f"Market Insights: {ga.market_insights}",
            f"Summary: {ga.summary}",
        ]
        if ga.gaps:
            gap_lines = [
                f"- {g.skill} ({g.importance}, ~{g.estimated_hours}h to learn)"
                for g in ga.gaps
            ]
            parts.append("Gaps:\n" + "\n".join(gap_lines))
        return "\n".join(parts)

    @staticmethod
    def _fallback() -> Strategy:
        return Strategy(
            phases=[
                Phase(
                    name="Phase 1: Foundation",
                    days="1-14",
                    focus="Core skill foundations",
                    tasks=[
                        StrategyTask(
                            task="Review target role requirements and create study plan",
                            hours=4,
                            priority="critical",
                            why="Need a clear roadmap before starting",
                        )
                    ],
                )
            ],
            priority_stack=["Review requirements"],
            skip_list=[],
            portfolio_projects=[],
            weekly_hours_needed=15,
            ready_by_date="",
        )
