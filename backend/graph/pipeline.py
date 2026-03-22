"""
LangGraph pipeline compilation for the Elevait career-analysis backend.

Assembles all nodes and conditional edges into a single compiled StateGraph.
Use ``get_pipeline()`` for a singleton instance.
"""

import logging

from langgraph.graph import StateGraph, START, END

from graph.state import PipelineState
from graph.nodes.profiler import profiler_node
from graph.nodes.profiler_validator import profiler_validator_node
from graph.nodes.job_scraper import job_scraper_node, broaden_search_node
from graph.nodes.gap_analyst import gap_analyst_node
from graph.nodes.strategist import strategist_node
from graph.nodes.strategy_validator import strategy_validator_node
from graph.nodes.judge import judge_node
from graph.edges import (
    after_profiler_validation,
    after_scraping,
)

logger = logging.getLogger(__name__)


def build_pipeline():
    """
    Build and compile the full career-analysis StateGraph.

    Graph topology::

        START
          |
        profiler  <---+
          |            |
        profiler_validator
          |            |
          +--[low confidence & retries < 2]--> retry_profiler --+
          |
        scrape_jobs
          |
          +--[0 jobs & not already broadened]--> broaden_search --+
          |                                                       |
        gap_analyst  <--------------------------------------------+
          |
        strategist  <---+
          |              |
        strategy_validator
          |
        judge (LLM-as-Judge quality evaluation)
          |
          +--[score < 70 & retries < 1]--> retry_strategist --+
          |
         END
    """
    graph = StateGraph(PipelineState)

    # ── Register nodes ────────────────────────────────────────────────────
    graph.add_node("profiler", profiler_node)
    graph.add_node("profiler_validator", profiler_validator_node)
    graph.add_node("scrape_jobs", job_scraper_node)
    graph.add_node("broaden_search", broaden_search_node)
    graph.add_node("gap_analyst", gap_analyst_node)
    graph.add_node("strategist", strategist_node)
    graph.add_node("strategy_validator", strategy_validator_node)
    graph.add_node("judge", judge_node)

    # Retry helper nodes -- increment retry_count and loop back
    def increment_retry(state: PipelineState) -> dict:
        return {"retry_count": state.get("retry_count", 0) + 1}

    graph.add_node("retry_profiler", increment_retry)
    graph.add_node("retry_strategist", increment_retry)

    # ── Edges ─────────────────────────────────────────────────────────────
    graph.add_edge(START, "profiler")
    graph.add_edge("profiler", "profiler_validator")

    graph.add_conditional_edges(
        "profiler_validator",
        after_profiler_validation,
        {
            "retry_profiler": "retry_profiler",
            "scrape_jobs": "scrape_jobs",
        },
    )
    graph.add_edge("retry_profiler", "profiler")

    graph.add_conditional_edges(
        "scrape_jobs",
        after_scraping,
        {
            "broaden_search": "broaden_search",
            "gap_analyst": "gap_analyst",
        },
    )
    graph.add_edge("broaden_search", "gap_analyst")

    graph.add_edge("gap_analyst", "strategist")
    graph.add_edge("strategist", "strategy_validator")
    graph.add_edge("strategy_validator", "judge")

    # Judge decides: pass -> END, fail -> retry strategist
    def after_judge(state: PipelineState) -> str:
        if not state.get("strategy_valid", True):
            if state.get("retry_count", 0) < 1:
                return "retry_strategist"
        return "end"

    graph.add_conditional_edges(
        "judge",
        after_judge,
        {
            "retry_strategist": "retry_strategist",
            "end": END,
        },
    )
    graph.add_edge("retry_strategist", "strategist")

    # ── Compile ───────────────────────────────────────────────────────────
    compiled = graph.compile()
    logger.info("LangGraph pipeline compiled successfully")
    return compiled


# ---------------------------------------------------------------------------
# Singleton accessor
# ---------------------------------------------------------------------------

_pipeline = None


def get_pipeline():
    """Return a singleton compiled pipeline instance."""
    global _pipeline
    if _pipeline is None:
        _pipeline = build_pipeline()
    return _pipeline
