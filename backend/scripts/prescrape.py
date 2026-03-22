"""
Pre-scrape common roles into the JD cache so the pipeline can serve
results instantly for popular queries.

Usage:
    cd backend && python scripts/prescrape.py
"""

# Fix macOS SSL certificate issue -- must be BEFORE any jobspy imports
import requests as _requests
import urllib3
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)
_original_request = _requests.Session.request
def _patched_request(self, method, url, **kwargs):
    kwargs.setdefault('verify', False)
    return _original_request(self, method, url, **kwargs)
_requests.Session.request = _patched_request

import sys
import os
import time
import logging

# Ensure backend/ is on the path so services.* imports work
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from services.job_scraper import JobScraper

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger(__name__)

# High-priority roles to pre-scrape
HIGH_PRIORITY_ROLES = [
    "AI Product Manager",
    "AI Engineer",
    "ML Engineer",
    "Data Scientist",
    "Software Engineer",
    "Full Stack Developer",
    "Frontend Engineer",
    "Backend Engineer",
    "DevOps Engineer",
    "Cloud Architect",
    "Product Manager",
    "Data Engineer",
]

# Locations to scrape for each role
LOCATIONS = ["Remote", "Bangalore", "San Francisco"]


def prescrape(roles=None, locations=None):
    """Scrape jobs for given roles/locations and save to cache."""
    roles = roles or HIGH_PRIORITY_ROLES
    locations = locations or LOCATIONS

    scraper = JobScraper(cache_dir="data/cached_jobs")
    total = len(roles) * len(locations)
    done = 0
    success = 0
    failed = 0

    print(f"\n{'='*60}")
    print(f"  Pre-scraping {len(roles)} roles x {len(locations)} locations = {total} queries")
    print(f"{'='*60}\n")

    for role in roles:
        for location in locations:
            done += 1
            tag = f"[{done}/{total}]"
            print(f"{tag} Scraping: '{role}' in '{location}' ... ", end="", flush=True)
            try:
                jobs = scraper.scrape(role=role, location=location, results_wanted=10)
                if jobs:
                    print(f"{len(jobs)} jobs cached")
                    success += 1
                else:
                    print("0 jobs (empty result)")
                    failed += 1
            except Exception as exc:
                print(f"ERROR: {exc}")
                failed += 1

            # Brief pause to avoid rate-limiting
            time.sleep(2)

    print(f"\n{'='*60}")
    print(f"  Done: {success} succeeded, {failed} failed out of {total}")
    print(f"  Cache files: {scraper.cache.list_cached()}")
    print(f"{'='*60}\n")


if __name__ == "__main__":
    prescrape()
