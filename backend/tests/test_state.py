"""Tests for graph/state.py."""

def test_pipeline_state_creation():
    """PipelineState can be created with minimal fields."""
    from graph.state import PipelineState
    state: PipelineState = {
        "resume_text": "Test resume",
        "target_role": "Engineer",
        "errors": [],
        "retry_count": 0,
        "node_messages": [],
        "current_node": "",
        "scraped_jobs": [],
        "jd_snippets": [],
        "profiler_confidence": 0.0,
        "strategy_valid": True,
    }
    assert state["resume_text"] == "Test resume"
    assert state["target_role"] == "Engineer"

def test_pipeline_state_optional_fields():
    """Optional fields can be None."""
    from graph.state import PipelineState
    state: PipelineState = {
        "resume_text": "",
        "target_role": "PM",
        "quick_profile": None,
        "target_jd": None,
        "profiler_result": None,
        "gap_analysis": None,
        "strategy": None,
        "errors": [],
        "retry_count": 0,
        "node_messages": [],
        "current_node": "",
        "scraped_jobs": [],
        "jd_snippets": [],
        "profiler_confidence": 0.0,
        "strategy_valid": True,
    }
    assert state["quick_profile"] is None
