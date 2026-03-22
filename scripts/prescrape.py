#!/usr/bin/env python3
"""Pre-scrape common job searches to populate the cache before deployment."""

import sys
import os
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from backend.services.job_scraper import JobScraper

COMMON_ROLES = [
    "AI Engineer",
    "ML Engineer",
    "Data Scientist",
    "MLOps Engineer",
    "AI Product Manager",
    "LLM Engineer",
    "NLP Engineer",
    "Computer Vision Engineer",
    "AI Research Scientist",
    "Software Engineer",
    "Backend Engineer",
    "Frontend Engineer",
    "Full Stack Developer",
    "DevOps Engineer",
    "Cloud Engineer",
    "Data Engineer",
    "Product Manager",
]

LOCATIONS = ["Remote", "San Francisco", "New York", "Bangalore"]


def main():
    scraper = JobScraper(cache_dir=os.path.join(os.path.dirname(__file__), '..', 'data', 'cached_jobs'))
    total = len(COMMON_ROLES) * len(LOCATIONS)
    done = 0

    print(f"Pre-scraping {total} role+location combinations...\n")

    for role in COMMON_ROLES:
        for location in LOCATIONS:
            done += 1
            print(f"[{done}/{total}] Scraping: {role} in {location}...", end=" ", flush=True)
            try:
                jobs = scraper.scrape(role=role, location=location, count=10)
                print(f"OK — {len(jobs)} jobs cached")
            except Exception as e:
                print(f"FAILED — {e}")

            # Rate-limit delay to avoid getting blocked
            time.sleep(2)

    print(f"\nDone! Cached data is in: {scraper.cache_dir}")


if __name__ == "__main__":
    main()
