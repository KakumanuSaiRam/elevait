"""
Profiler Agent -- analyses a resume or quick profile and produces a structured ProfilerResult.
"""

import json
import re
import logging
from typing import Optional, Dict, Any

from services.claude_client import ClaudeClient
from models.schemas import ProfilerResult, SkillDetail

logger = logging.getLogger(__name__)

SKILL_KEYWORDS = {
    "language": ["python", "java", "javascript", "typescript", "go", "rust", "c++", "c#", "ruby", "php", "scala", "kotlin", "swift", "r", "sql", "bash", "shell"],
    "framework": ["react", "angular", "vue", "next.js", "nextjs", "django", "flask", "fastapi", "spring", "express", "node.js", "nodejs", "rails", "laravel", ".net", "tensorflow", "pytorch", "langchain", "langgraph", "dspy", "streamlit"],
    "cloud": ["aws", "gcp", "azure", "docker", "kubernetes", "terraform", "ci/cd", "jenkins", "github actions"],
    "database": ["postgresql", "mysql", "mongodb", "redis", "elasticsearch", "dynamodb", "cassandra", "snowflake", "bigquery", "redshift", "trino", "clickhouse"],
    "ai_ml": ["machine learning", "deep learning", "nlp", "computer vision", "llm", "rag", "genai", "generative ai", "transformers", "fine-tuning", "prompt engineering", "multi-agent", "swarm", "agentic", "vector", "embeddings", "rlaif", "rlhf", "mcp"],
    "data": ["spark", "kafka", "airflow", "dbt", "etl", "data pipeline", "data warehouse", "olap", "medallion architecture", "looker", "tableau", "superset", "power bi", "qlikview", "data studio", "text-to-sql"],
    "methodology": ["agile", "scrum", "kanban", "devops", "mlops", "a/b testing", "a/b experimentation"],
    "product": ["product management", "product roadmap", "product strategy", "stakeholder management", "user research", "product analytics", "cost-benefit analysis", "rapid prototyping"],
    "soft_skill": ["leadership", "communication", "cross-functional", "team management", "mentoring", "presentation"],
}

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

Respond with ONLY valid JSON (no markdown fences, no commentary). Use this exact schema:
{
  "skills": [{"name": "...", "category": "...", "proficiency": "..."}],
  "archetype": "...",
  "years_experience": 0,
  "strengths": ["..."],
  "current_level": "...",
  "transferable_skills": ["..."]
}
"""


def _extract_json(text: str) -> str:
    """Strip markdown code fences and leading/trailing non-JSON text."""
    # Remove ```json ... ``` fences
    text = re.sub(r"```(?:json)?\s*", "", text)
    text = re.sub(r"```", "", text)
    text = text.strip()

    # Try to find the outermost JSON object
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        text = text[start : end + 1]

    return text


class ProfilerAgent:
    """Analyze a candidate's background and extract structured skills/profile."""

    def __init__(self, client: ClaudeClient):
        self.client = client

    def analyze(
        self,
        resume_text: Optional[str] = None,
        quick_profile: Optional[Dict[str, Any]] = None,
    ) -> ProfilerResult:
        """
        Run the profiler on resume text or a quick-profile dict.
        Returns a ProfilerResult with best-effort parsing.
        """
        if not resume_text and not quick_profile:
            logger.warning("ProfilerAgent.analyze called with no input")
            return ProfilerResult()

        # Build user message
        if resume_text:
            user_message = f"Analyze this resume:\n\n{resume_text}"
        else:
            user_message = (
                "Analyze this quick profile:\n\n"
                f"Current Role: {quick_profile.get('current_role', 'N/A')}\n"
                f"Years of Experience: {quick_profile.get('years_experience', 'N/A')}\n"
                f"Top Skills: {', '.join(quick_profile.get('top_skills', []))}\n"
            )

        try:
            raw = self.client.chat(
                system_prompt=PROFILER_SYSTEM_PROMPT,
                user_message=user_message,
                temperature=0.2,
            )
            logger.debug("Profiler raw response length: %d", len(raw))
            return self._parse_response(raw, quick_profile, resume_text)
        except Exception as exc:
            logger.error("ProfilerAgent.analyze failed: %s", exc, exc_info=True)
            # Use local parser for resume text, quick_profile fallback otherwise
            if resume_text:
                return self._local_parse_resume(resume_text)
            return self._fallback_result(quick_profile)

    # ── local resume parser (no API needed) ──────────────────────────────

    def _local_parse_resume(self, resume_text: str) -> ProfilerResult:
        """
        Parse a resume locally using regex and keyword matching.
        Works entirely offline -- no API call required.
        """
        text_lower = resume_text.lower()

        # ── 1. Extract years of experience ───────────────────────────────
        years = 0.0
        yoe_matches = re.findall(r"(\d+\.?\d*)\+?\s*years", text_lower)
        if yoe_matches:
            years = max(float(y) for y in yoe_matches)

        # Also try date-range heuristic: "2015 - present", "2018 - 2023"
        if years == 0.0:
            date_ranges = re.findall(
                r"(20\d{2})\s*[-–]\s*(present|current|now|20\d{2})", text_lower
            )
            if date_ranges:
                spans = []
                for start_yr, end_yr in date_ranges:
                    end = 2026 if end_yr in ("present", "current", "now") else int(end_yr)
                    spans.append(end - int(start_yr))
                years = max(spans) if spans else 0.0

        years_int = int(round(years))

        # ── 2. Extract skills via keyword dictionary ─────────────────────
        # Build context windows for proficiency estimation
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

        skills: list[SkillDetail] = []
        category_counts: Dict[str, int] = {}

        for category, keywords in SKILL_KEYWORDS.items():
            for kw in keywords:
                # Use word-boundary-aware search for short keywords
                pattern = re.compile(
                    r"(?<![a-zA-Z])" + re.escape(kw) + r"(?![a-zA-Z])",
                    re.IGNORECASE,
                )
                match = pattern.search(resume_text)
                if match:
                    # Determine proficiency from surrounding context
                    start = max(0, match.start() - 200)
                    end = min(len(resume_text), match.end() + 200)
                    context = resume_text[start:end]

                    if expert_indicators.search(context):
                        proficiency = "advanced"
                    elif beginner_indicators.search(context):
                        proficiency = "beginner"
                    else:
                        proficiency = "intermediate"

                    skills.append(SkillDetail(
                        name=kw,
                        category=category,
                        proficiency=proficiency,
                    ))
                    category_counts[category] = category_counts.get(category, 0) + 1

        # ── 3. Determine current level from years ────────────────────────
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

        # ── 4. Generate archetype from top skill categories ──────────────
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
            top_cat = max(category_counts, key=category_counts.get)
            archetype = archetype_map.get(top_cat, "General Technologist")
        else:
            archetype = "General Professional"

        # ── 5. Extract strengths from skills ─────────────────────────────
        advanced_skills = [s.name for s in skills if s.proficiency in ("advanced", "expert")]
        strengths = advanced_skills[:5] if advanced_skills else [s.name for s in skills[:3]]

        # ── 6. Transferable skills ───────────────────────────────────────
        transferable_categories = {"soft_skill", "methodology", "product"}
        transferable = [
            s.name for s in skills if s.category in transferable_categories
        ]

        logger.info(
            "Local resume parse: %d skills found, %d years, level=%s, archetype=%s",
            len(skills), years_int, current_level, archetype,
        )

        return ProfilerResult(
            skills=skills,
            archetype=archetype,
            years_experience=years_int,
            strengths=strengths,
            current_level=current_level,
            transferable_skills=transferable,
        )

    # ── parsing ──────────────────────────────────────────────────────────

    def _parse_response(
        self,
        raw: str,
        quick_profile: Optional[Dict[str, Any]] = None,
        resume_text: Optional[str] = None,
    ) -> ProfilerResult:
        """Parse Claude's JSON response into a ProfilerResult."""
        try:
            cleaned = _extract_json(raw)
            data = json.loads(cleaned)
        except json.JSONDecodeError as exc:
            logger.warning("JSON parse failed (%s), using fallback", exc)
            if resume_text:
                return self._local_parse_resume(resume_text)
            return self._fallback_result(quick_profile)

        try:
            skills = [
                SkillDetail(
                    name=s.get("name", ""),
                    category=s.get("category", ""),
                    proficiency=s.get("proficiency", ""),
                )
                for s in data.get("skills", [])
                if s.get("name")
            ]

            return ProfilerResult(
                skills=skills,
                archetype=data.get("archetype", ""),
                years_experience=int(data.get("years_experience", 0)),
                strengths=data.get("strengths", []),
                current_level=data.get("current_level", ""),
                transferable_skills=data.get("transferable_skills", []),
            )
        except Exception as exc:
            logger.warning("ProfilerResult construction failed: %s", exc)
            if resume_text:
                return self._local_parse_resume(resume_text)
            return self._fallback_result(quick_profile)

    @staticmethod
    def _fallback_result(quick_profile: Optional[Dict[str, Any]] = None) -> ProfilerResult:
        """Construct a minimal ProfilerResult from the quick profile when Claude fails."""
        if not quick_profile:
            return ProfilerResult()

        skills = [
            SkillDetail(name=s, category="unknown", proficiency="intermediate")
            for s in quick_profile.get("top_skills", [])
        ]
        return ProfilerResult(
            skills=skills,
            archetype="General Professional",
            years_experience=int(quick_profile.get("years_experience", 0)),
            strengths=quick_profile.get("top_skills", [])[:3],
            current_level="mid",
            transferable_skills=[],
        )
