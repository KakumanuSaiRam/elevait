"""
Gap Analyst Agent -- compares a profiler result against real job descriptions
to determine readiness and skill gaps.
"""

import json
import re
import logging
from typing import List, Dict, Any

from services.claude_client import ClaudeClient
from services.job_scraper import JobScraper
from models.schemas import (
    ProfilerResult,
    GapAnalysis,
    MatchedSkill,
    GapDetail,
)

logger = logging.getLogger(__name__)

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
    """Strip markdown code fences and leading/trailing non-JSON text."""
    text = re.sub(r"```(?:json)?\s*", "", text)
    text = re.sub(r"```", "", text)
    text = text.strip()

    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        text = text[start : end + 1]

    return text


class GapAnalystAgent:
    """Compare candidate profile to real job postings and identify gaps."""

    def __init__(self, client: ClaudeClient, scraper: JobScraper):
        self.client = client
        self.scraper = scraper

    def analyze(
        self,
        profiler_result: ProfilerResult,
        target_role: str,
        target_location: str = "Remote",
        target_jd: str = None,
    ) -> GapAnalysis:
        """
        Scrape real jobs, feed them + profile to Claude, return GapAnalysis.
        """
        # ── scrape jobs ──────────────────────────────────────────────────
        jobs = self.scraper.scrape(
            role=target_role,
            location=target_location,
            results_wanted=10,
        )
        logger.info("GapAnalyst has %d job postings to work with", len(jobs))

        # ── extract requirement snippets ─────────────────────────────────
        requirements = self.scraper.extract_requirements(jobs)
        jd_text = self._format_jd_snippets(requirements, jobs)

        # ── prepend user-provided JD if available ────────────────────────
        if target_jd:
            jd_text = f"### PRIMARY Job Description (the specific role user is applying to)\n{target_jd[:3000]}\n\n" + jd_text

        # ── build profile summary ────────────────────────────────────────
        profile_summary = self._format_profile(profiler_result)

        user_message = (
            f"## Candidate Profile\n{profile_summary}\n\n"
            f"## Target Role\n{target_role}\n\n"
            f"## Real Job Description Snippets ({len(jobs)} postings)\n{jd_text}"
        )

        # ── call Claude ──────────────────────────────────────────────────
        try:
            raw = self.client.chat(
                system_prompt=GAP_ANALYST_SYSTEM_PROMPT,
                user_message=user_message,
                temperature=0.25,
                max_tokens=4096,
            )
            logger.debug("GapAnalyst raw response length: %d", len(raw))
            return self._parse_response(raw, target_role)
        except Exception as exc:
            logger.error("GapAnalystAgent.analyze failed: %s", exc, exc_info=True)
            return self._fallback(target_role, profiler_result=profiler_result)

    # ── response parsing ─────────────────────────────────────────────────

    def _parse_response(self, raw: str, target_role: str) -> GapAnalysis:
        try:
            cleaned = _extract_json(raw)
            data = json.loads(cleaned)
        except json.JSONDecodeError as exc:
            logger.warning("GapAnalyst JSON parse failed (%s), using fallback", exc)
            return self._fallback(target_role)

        try:
            matched = [
                MatchedSkill(
                    name=m.get("name", ""),
                    current=m.get("current", ""),
                    required=m.get("required", ""),
                    status=m.get("status", ""),
                )
                for m in data.get("matched_skills", [])
            ]

            gaps = [
                GapDetail(
                    skill=g.get("skill", ""),
                    importance=g.get("importance", ""),
                    found_in_jds=int(g.get("found_in_jds", 0)),
                    estimated_hours=int(g.get("estimated_hours", 0)),
                    resource=g.get("resource", {}),
                )
                for g in data.get("gaps", [])
            ]

            return GapAnalysis(
                readiness_score=int(data.get("readiness_score", 0)),
                target_role=data.get("target_role", target_role),
                market_insights=data.get("market_insights", ""),
                matched_skills=matched,
                gaps=gaps,
                summary=data.get("summary", ""),
            )
        except Exception as exc:
            logger.warning("GapAnalysis construction failed: %s", exc)
            return self._fallback(target_role)

    # ── helpers ──────────────────────────────────────────────────────────

    @staticmethod
    def _format_profile(pr: ProfilerResult) -> str:
        skills_str = ", ".join(
            f"{s.name} ({s.proficiency})" for s in pr.skills
        )
        return (
            f"Archetype: {pr.archetype}\n"
            f"Level: {pr.current_level}\n"
            f"Years of Experience: {pr.years_experience}\n"
            f"Skills: {skills_str}\n"
            f"Strengths: {', '.join(pr.strengths)}\n"
            f"Transferable Skills: {', '.join(pr.transferable_skills)}"
        )

    @staticmethod
    def _format_jd_snippets(
        requirements: List[str], jobs: List[Dict[str, Any]]
    ) -> str:
        parts: List[str] = []
        for i, req in enumerate(requirements[:8], 1):
            title = jobs[i - 1].get("title", "Job") if i - 1 < len(jobs) else "Job"
            company = jobs[i - 1].get("company", "Unknown") if i - 1 < len(jobs) else "Unknown"
            parts.append(f"### JD {i}: {title} at {company}\n{req[:1200]}\n")
        return "\n".join(parts) if parts else "No job descriptions available."

    @staticmethod
    def _fallback(
        target_role: str,
        profiler_result: ProfilerResult = None,
    ) -> GapAnalysis:
        matched_skills: List[MatchedSkill] = []
        gaps: List[GapDetail] = []
        readiness = 50

        # ── If we have profiler skills, use them for a smarter fallback ──
        if profiler_result and profiler_result.skills:
            skills = profiler_result.skills
            readiness = min(75, 30 + len(skills) * 3)

            matched_skills = [
                MatchedSkill(
                    name=s.name,
                    current=s.proficiency or "intermediate",
                    required="intermediate",
                    status="met",
                )
                for s in skills
            ]

        # ── Suggest common gaps based on target role keywords ────────────
        role_lower = target_role.lower()

        role_gap_suggestions: Dict[str, List[Dict[str, Any]]] = {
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

        # Find matching role keywords and collect gap suggestions
        matched_skill_names = {s.name.lower() for s in matched_skills}
        for keyword, suggestions in role_gap_suggestions.items():
            if keyword in role_lower:
                for sg in suggestions:
                    # Don't suggest gaps for skills the candidate already has
                    if sg["skill"].lower() not in matched_skill_names:
                        gaps.append(GapDetail(
                            skill=sg["skill"],
                            importance=sg["importance"],
                            found_in_jds=0,
                            estimated_hours=sg["hours"],
                            resource={},
                        ))

        # If no role-specific gaps were found, add generic ones
        if not gaps:
            gaps = [
                GapDetail(skill="System Design", importance="high", found_in_jds=0, estimated_hours=40, resource={}),
                GapDetail(skill="Domain-specific Knowledge", importance="medium", found_in_jds=0, estimated_hours=30, resource={}),
            ]

        summary_parts = []
        if matched_skills:
            summary_parts.append(
                f"Based on your profile, {len(matched_skills)} skills align with the {target_role} role."
            )
        if gaps:
            critical = [g for g in gaps if g.importance == "critical"]
            if critical:
                summary_parts.append(
                    f"There {'is' if len(critical) == 1 else 'are'} {len(critical)} critical "
                    f"gap{'s' if len(critical) != 1 else ''} to address."
                )
        if not summary_parts:
            summary_parts.append("Analysis generated with limited data. Please try again for detailed results.")

        return GapAnalysis(
            readiness_score=readiness,
            target_role=target_role,
            market_insights=f"Fallback analysis for {target_role}. Live market data was unavailable.",
            matched_skills=matched_skills,
            gaps=gaps,
            summary=" ".join(summary_parts),
        )

    def get_scraped_jobs(self, role: str, location: str = "Remote", count: int = 10) -> List[Dict[str, Any]]:
        """Public helper so the API can return the raw JDs used."""
        return self.scraper.scrape(role=role, location=location, results_wanted=count)
