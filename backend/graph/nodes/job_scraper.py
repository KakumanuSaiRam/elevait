"""
Job scraper nodes -- fetch live job postings using the existing JobScraper
service and extract requirement snippets for downstream gap analysis.
"""

import logging
from graph.state import PipelineState

logger = logging.getLogger(__name__)


def job_scraper_node(state: PipelineState) -> dict:
    """Scrape jobs for the target role and location."""
    from services.job_scraper import JobScraper

    target_role = state.get("target_role", "")
    location = state.get("target_location", "Remote")

    try:
        scraper = JobScraper(cache_dir="data/cached_jobs")
        jobs = scraper.scrape(role=target_role, location=location, results_wanted=10)

        # Extract requirement snippets for the gap analyst
        snippets = scraper.extract_requirements(jobs) if jobs else []

        msg = (
            f"Found {len(jobs)} job postings"
            if jobs
            else "No job postings found, will use AI knowledge"
        )
        logger.info("job_scraper_node: %s (role=%s, location=%s)", msg, target_role, location)

        return {
            "scraped_jobs": jobs,
            "jd_snippets": snippets,
            "current_node": "scrape_jobs",
            "node_messages": [{"node": "job_scraper", "message": msg, "tools_used": [
                {"tool": "Indeed Job Search", "description": f"Searched Indeed for '{target_role}' positions in {location}"},
                {"tool": "Google Jobs Search", "description": f"Searched Google Jobs for matching '{target_role}' postings"},
                {"tool": "JD Requirement Extractor", "description": f"Extracted key requirements from {len(snippets)} job descriptions"},
            ]}],
        }

    except Exception as e:
        logger.error("job_scraper_node failed: %s", e)
        return {
            "scraped_jobs": [],
            "jd_snippets": [],
            "errors": [f"Job scraping failed: {str(e)[:100]}"],
            "current_node": "scrape_jobs",
            "node_messages": [
                {"node": "job_scraper", "message": f"Scraping error: {str(e)[:80]}", "tools_used": [
                    {"tool": "Indeed Job Search", "description": f"Attempted to search Indeed for '{target_role}' positions in {location}"},
                    {"tool": "Google Jobs Search", "description": f"Attempted to search Google Jobs for '{target_role}' postings"},
                ]}
            ],
        }


def broaden_search_node(state: PipelineState) -> dict:
    """Try a broader job search when the initial search returned no results."""
    from services.job_scraper import JobScraper

    target_role = state.get("target_role", "")

    try:
        scraper = JobScraper(cache_dir="data/cached_jobs")

        # First attempt: same role, Remote location
        jobs = scraper.scrape(role=target_role, location="Remote", results_wanted=10)

        if not jobs:
            # Second attempt: simplify the role name
            simplified = target_role.split(" at ")[0].split(" - ")[0].strip()
            if simplified != target_role:
                jobs = scraper.scrape(role=simplified, location="Remote", results_wanted=10)

        if not jobs:
            # Third attempt: use only the first two words of the role
            words = target_role.split()
            if len(words) > 2:
                short_role = " ".join(words[:2])
                jobs = scraper.scrape(role=short_role, location="Remote", results_wanted=10)

        snippets = scraper.extract_requirements(jobs) if jobs else []

        msg = (
            f"Broadened search: {len(jobs)} postings found"
            if jobs
            else "No postings found even with broadened search"
        )
        logger.info("broaden_search_node: %s", msg)

        return {
            "scraped_jobs": jobs,
            "jd_snippets": snippets,
            "current_node": "broaden_search",
            "node_messages": [{"node": "job_scraper", "message": msg, "tools_used": [
                {"tool": "Indeed Job Search", "description": f"Broadened search on Indeed for '{target_role}' (Remote)"},
                {"tool": "Google Jobs Search", "description": f"Broadened search on Google Jobs for '{target_role}' postings"},
                {"tool": "JD Requirement Extractor", "description": f"Extracted key requirements from {len(snippets)} job descriptions"},
            ]}],
        }

    except Exception as e:
        logger.error("broaden_search_node failed: %s", e)
        return {
            "scraped_jobs": [],
            "jd_snippets": [],
            "errors": [f"Broadened search failed: {str(e)[:100]}"],
            "current_node": "broaden_search",
            "node_messages": [
                {"node": "job_scraper", "message": f"Broadened search error: {str(e)[:80]}", "tools_used": [
                    {"tool": "Indeed Job Search", "description": f"Attempted broadened search on Indeed for '{target_role}'"},
                    {"tool": "Google Jobs Search", "description": f"Attempted broadened search on Google Jobs for '{target_role}'"},
                ]}
            ],
        }
