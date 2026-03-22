"""
Conditional edge functions for the LangGraph career-analysis pipeline.

Each function inspects the current PipelineState and returns a string key
that maps to the next node in the graph.
"""

from graph.state import PipelineState


def after_profiler_validation(state: PipelineState) -> str:
    """
    Decide whether to retry the profiler or proceed to job scraping.

    Retries when confidence is too low and we haven't exhausted retries.
    """
    confidence = state.get("profiler_confidence", 0.0)
    retries = state.get("retry_count", 0)

    if confidence < 0.3 and retries < 2:
        return "retry_profiler"
    return "scrape_jobs"


def after_scraping(state: PipelineState) -> str:
    """
    Decide whether to broaden the job search or proceed to gap analysis.

    If no jobs were found AND we haven't already tried broadening, broaden.
    """
    jobs = state.get("scraped_jobs", [])
    current = state.get("current_node", "")

    if len(jobs) == 0 and current != "broaden_search":
        return "broaden_search"
    return "gap_analyst"


def after_strategy_validation(state: PipelineState) -> str:
    """
    Decide whether to retry the strategist or finish the pipeline.

    Retries once if the strategy was flagged as invalid.
    """
    if not state.get("strategy_valid", True):
        if state.get("retry_count", 0) < 1:
            return "retry_strategist"
        return "end"
    return "end"
