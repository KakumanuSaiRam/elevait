"""
Job scraper service using python-jobspy, with file-based cache fallback.
"""

# Fix macOS SSL certificate issue for job scraping
# Must be applied BEFORE any jobspy imports (jobspy uses requests internally)
import requests as _requests
import urllib3
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)
_original_request = _requests.Session.request
def _patched_request(self, method, url, **kwargs):
    kwargs.setdefault('verify', False)
    return _original_request(self, method, url, **kwargs)
_requests.Session.request = _patched_request

import logging
import math
import os
from typing import List, Dict, Any, Optional

from services.jd_cache import JDCache

logger = logging.getLogger(__name__)


def _sanitize_value(val: Any) -> Any:
    """Convert pandas NaN / NaT / Timestamp values to JSON-safe Python types."""
    if val is None:
        return None
    # numpy / pandas NaN
    try:
        if isinstance(val, float) and math.isnan(val):
            return None
    except (TypeError, ValueError):
        pass
    # pandas NaT
    try:
        import pandas as pd
        if pd.isna(val):
            return None
    except Exception:
        pass
    # pandas Timestamp -> ISO string
    try:
        if hasattr(val, "isoformat"):
            return val.isoformat()
    except Exception:
        pass
    return val


def _row_to_dict(row: Dict[str, Any]) -> Dict[str, Any]:
    """Sanitize every value in a row dict."""
    return {k: _sanitize_value(v) for k, v in row.items()}


class JobScraper:
    """Scrape live job postings with python-jobspy, cache results."""

    def __init__(self, cache_dir: str = "data/cached_jobs"):
        self.cache = JDCache(cache_dir)

    def scrape(
        self,
        role: str,
        location: str = "Remote",
        results_wanted: int = 10,
    ) -> List[Dict[str, Any]]:
        """
        Try live scrape via jobspy; on any failure fall back to cache.
        Returns a list of job dicts with sanitized values.
        """
        jobs: List[Dict[str, Any]] = []

        # ── attempt live scrape ──────────────────────────────────────────
        try:
            logger.info("Scraping live jobs  role=%s  location=%s  count=%d", role, location, results_wanted)
            from jobspy import scrape_jobs

            df = scrape_jobs(
                site_name=["indeed", "google"],
                search_term=role,
                location=location,
                results_wanted=results_wanted,
                hours_old=72,
                country_indeed="USA",
            )

            if df is not None and not df.empty:
                for _, row in df.iterrows():
                    sanitized = _row_to_dict(row.to_dict())
                    jobs.append(self._normalize_job(sanitized))
                logger.info("Scraped %d live jobs for '%s'", len(jobs), role)
                # cache for later
                self.cache.put(role, location, jobs)
                return jobs
            else:
                logger.warning("Live scrape returned empty dataframe")

        except Exception as exc:
            logger.warning("Live scrape failed, falling back to cache: %s", exc)

        # ── fallback to cache ────────────────────────────────────────────
        cached = self.cache.get(role, location)
        if cached:
            logger.info("Using %d cached jobs for '%s'", len(cached), role)
            return cached

        logger.warning("No live or cached jobs found for '%s' in '%s'", role, location)
        return []

    def extract_requirements(self, jobs: List[Dict[str, Any]]) -> List[str]:
        """
        Extract requirement snippets from job descriptions.
        This is a simple heuristic extractor; the heavy analysis is done by Claude.
        """
        requirements: List[str] = []
        keywords = [
            "requirements", "qualifications", "what you'll need",
            "must have", "required skills", "what we're looking for",
            "you should have", "experience with", "proficiency in",
        ]

        for job in jobs:
            desc = job.get("description") or ""
            if not desc:
                continue
            desc_lower = desc.lower()
            for kw in keywords:
                idx = desc_lower.find(kw)
                if idx != -1:
                    # grab up to 1500 chars after the keyword
                    snippet = desc[idx : idx + 1500]
                    requirements.append(snippet.strip())
                    break
            else:
                # no keyword found, take first 800 chars as fallback
                if len(desc) > 100:
                    requirements.append(desc[:800].strip())

        return requirements

    # ── internal helpers ─────────────────────────────────────────────────

    def _normalize_job(self, raw: Dict[str, Any]) -> Dict[str, Any]:
        """Map jobspy column names to our JobResult schema keys."""
        return {
            "title": raw.get("title") or raw.get("job_title") or "Unknown",
            "company": raw.get("company") or raw.get("company_name"),
            "location": raw.get("location") or raw.get("job_location"),
            "description": raw.get("description") or raw.get("job_description"),
            "url": raw.get("job_url") or raw.get("url") or raw.get("link"),
            "date_posted": raw.get("date_posted"),
            "salary_min": self._safe_float(raw.get("min_amount") or raw.get("salary_min")),
            "salary_max": self._safe_float(raw.get("max_amount") or raw.get("salary_max")),
            "source": raw.get("site") or raw.get("source"),
        }

    @staticmethod
    def _safe_float(val: Any) -> Optional[float]:
        """Convert to float or return None."""
        if val is None:
            return None
        try:
            f = float(val)
            if math.isnan(f):
                return None
            return f
        except (ValueError, TypeError):
            return None
