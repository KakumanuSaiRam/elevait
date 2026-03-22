"""
Resume Evaluator Agent -- evaluates resume FORMAT and quality (not skills).
"""

import json
import re
import logging
from typing import Dict

from services.claude_client import ClaudeClient

logger = logging.getLogger(__name__)

EVALUATOR_SYSTEM_PROMPT = """\
You are an expert resume reviewer and ATS (Applicant Tracking System) specialist.
Your job is to evaluate a resume's FORMAT, structure, and content quality.

Evaluate the following aspects:

1. **ATS Score** (0-100): How well would this resume pass automated ATS systems?
   Consider: standard section headings, no tables/columns/graphics, parseable format,
   keyword density, consistent date formatting, standard fonts implied by text structure.

2. **Format Score** (0-100): Layout, structure, readability.
   Consider: clear section separation, consistent formatting, appropriate length,
   logical ordering, use of bullet points, white space usage.

3. **Content Score** (0-100): Clarity, impact, quantification of achievements.
   Consider: action verbs, quantified results, relevance, conciseness,
   achievement-oriented vs duty-oriented descriptions.

4. **Section Analysis**: For each standard section, rate its presence and quality:
   - Contact Info
   - Professional Summary / Objective
   - Work Experience
   - Education
   - Skills
   - Projects
   - Certifications
   Each section gets a status of "good", "warning", or "missing" with specific feedback.

5. **Issues**: List specific problems found, each with severity "critical", "warning", or "info".

6. **Suggestions**: Specific actionable improvement recommendations.

7. **Missing Keywords**: If a target role is provided, list keywords that should be added.

Respond with ONLY valid JSON (no markdown fences, no commentary). Use this exact schema:
{
  "ats_score": 0,
  "format_score": 0,
  "content_score": 0,
  "overall_score": 0,
  "sections": [
    {"name": "Contact Info", "status": "good|warning|missing", "feedback": "..."},
    {"name": "Professional Summary", "status": "good|warning|missing", "feedback": "..."},
    {"name": "Work Experience", "status": "good|warning|missing", "feedback": "..."},
    {"name": "Education", "status": "good|warning|missing", "feedback": "..."},
    {"name": "Skills", "status": "good|warning|missing", "feedback": "..."},
    {"name": "Projects", "status": "good|warning|missing", "feedback": "..."},
    {"name": "Certifications", "status": "good|warning|missing", "feedback": "..."}
  ],
  "issues": [{"severity": "critical|warning|info", "text": "..."}],
  "suggestions": ["..."],
  "missing_keywords": ["..."],
  "summary": "Overall 2-3 sentence assessment of the resume."
}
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


class ResumeEvaluatorAgent:
    """Evaluate resume format and quality, returning structured feedback."""

    def __init__(self, client: ClaudeClient):
        self.client = client

    def evaluate(self, resume_text: str, target_role: str = "") -> Dict:
        """Evaluate resume format and return structured feedback dict."""
        if not resume_text or not resume_text.strip():
            logger.warning("ResumeEvaluatorAgent.evaluate called with empty text")
            return self._empty_result()

        user_message = f"Evaluate this resume:\n\n{resume_text}"
        if target_role:
            user_message += (
                f"\n\n---\nTarget Role: {target_role}\n"
                "Please also identify missing keywords relevant to this target role."
            )

        try:
            raw = self.client.chat(
                system_prompt=EVALUATOR_SYSTEM_PROMPT,
                user_message=user_message,
                temperature=0.2,
                max_tokens=4096,
            )
            logger.debug("ResumeEvaluator raw response length: %d", len(raw))
            return self._parse_response(raw)
        except Exception as exc:
            logger.error("ResumeEvaluatorAgent.evaluate failed: %s", exc, exc_info=True)
            return self._empty_result()

    def _parse_response(self, raw: str) -> Dict:
        """Parse Claude's JSON response into a result dict."""
        try:
            cleaned = _extract_json(raw)
            data = json.loads(cleaned)
        except json.JSONDecodeError as exc:
            logger.warning("JSON parse failed (%s), returning empty result", exc)
            return self._empty_result()

        # Ensure all expected keys exist with correct types
        result = {
            "ats_score": int(data.get("ats_score", 0)),
            "format_score": int(data.get("format_score", 0)),
            "content_score": int(data.get("content_score", 0)),
            "overall_score": int(data.get("overall_score", 0)),
            "sections": [],
            "issues": [],
            "suggestions": data.get("suggestions", []),
            "missing_keywords": data.get("missing_keywords", []),
            "summary": data.get("summary", ""),
        }

        # Parse sections
        for s in data.get("sections", []):
            result["sections"].append({
                "name": s.get("name", ""),
                "status": s.get("status", ""),
                "feedback": s.get("feedback", ""),
            })

        # Parse issues
        for i in data.get("issues", []):
            result["issues"].append({
                "severity": i.get("severity", ""),
                "text": i.get("text", ""),
            })

        # Compute overall_score if not provided
        if result["overall_score"] == 0 and any(
            result[k] > 0 for k in ("ats_score", "format_score", "content_score")
        ):
            result["overall_score"] = round(
                (result["ats_score"] + result["format_score"] + result["content_score"]) / 3
            )

        return result

    @staticmethod
    def _empty_result() -> Dict:
        """Return a minimal empty evaluation result."""
        return {
            "ats_score": 0,
            "format_score": 0,
            "content_score": 0,
            "overall_score": 0,
            "sections": [],
            "issues": [],
            "suggestions": [],
            "missing_keywords": [],
            "summary": "Unable to evaluate resume.",
        }
