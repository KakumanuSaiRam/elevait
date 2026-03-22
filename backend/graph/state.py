"""
Shared pipeline state for the LangGraph career-analysis pipeline.

Every node reads from and writes to this TypedDict.
Keys annotated with ``operator.add`` are *accumulator* fields --
LangGraph merges them by concatenation rather than replacement.
"""

from typing import TypedDict, Optional, List, Dict, Any
from typing_extensions import Annotated
import operator


class PipelineState(TypedDict, total=False):
    # ── Inputs ────────────────────────────────────────────────────────────
    resume_text: str
    quick_profile: Optional[Dict[str, Any]]
    target_role: str
    target_location: str
    target_jd: Optional[str]

    # ── Profiler ──────────────────────────────────────────────────────────
    profiler_result: Optional[Dict[str, Any]]
    profiler_confidence: float

    # ── Jobs ──────────────────────────────────────────────────────────────
    scraped_jobs: List[Dict[str, Any]]
    jd_snippets: List[str]

    # ── Gap analysis ──────────────────────────────────────────────────────
    gap_analysis: Optional[Dict[str, Any]]

    # ── Strategy ──────────────────────────────────────────────────────────
    strategy: Optional[Dict[str, Any]]
    strategy_valid: bool

    # ── Judge evaluation ───────────────────────────────────────────────────
    judge_evaluation: Optional[Dict[str, Any]]

    # ── Resume evaluation ─────────────────────────────────────────────────
    resume_eval: Optional[Dict[str, Any]]

    # ── Control flow ──────────────────────────────────────────────────────
    errors: Annotated[List[str], operator.add]          # accumulate errors
    retry_count: int
    current_node: str
    node_messages: Annotated[List[Dict[str, str]], operator.add]  # accumulate messages
