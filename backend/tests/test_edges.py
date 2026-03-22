"""Tests for graph/edges.py."""
from graph.edges import after_profiler_validation, after_scraping, after_strategy_validation

def test_after_profiler_high_confidence():
    state = {"profiler_confidence": 0.8, "retry_count": 0}
    assert after_profiler_validation(state) == "scrape_jobs"

def test_after_profiler_low_confidence_retries():
    state = {"profiler_confidence": 0.1, "retry_count": 0}
    assert after_profiler_validation(state) == "retry_profiler"

def test_after_profiler_low_confidence_max_retries():
    state = {"profiler_confidence": 0.1, "retry_count": 2}
    assert after_profiler_validation(state) == "scrape_jobs"

def test_after_scraping_with_jobs():
    state = {"scraped_jobs": [{"title": "Job 1"}], "current_node": "scrape_jobs"}
    assert after_scraping(state) == "gap_analyst"

def test_after_scraping_no_jobs_first_try():
    state = {"scraped_jobs": [], "current_node": "scrape_jobs"}
    assert after_scraping(state) == "broaden_search"

def test_after_scraping_no_jobs_after_broadening():
    state = {"scraped_jobs": [], "current_node": "broaden_search"}
    assert after_scraping(state) == "gap_analyst"

def test_after_strategy_valid():
    state = {"strategy_valid": True, "retry_count": 0}
    assert after_strategy_validation(state) == "end"

def test_after_strategy_invalid_retries():
    state = {"strategy_valid": False, "retry_count": 0}
    assert after_strategy_validation(state) == "retry_strategist"

def test_after_strategy_invalid_max_retries():
    state = {"strategy_valid": False, "retry_count": 1}
    assert after_strategy_validation(state) == "end"
