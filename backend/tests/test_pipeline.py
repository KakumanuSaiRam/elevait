"""Integration tests for the LangGraph pipeline."""
import json
from unittest.mock import patch, MagicMock

def test_pipeline_compiles():
    """Pipeline compiles without errors."""
    from graph.pipeline import build_pipeline
    pipeline = build_pipeline()
    nodes = list(pipeline.get_graph().nodes.keys())
    assert "profiler" in nodes
    assert "gap_analyst" in nodes
    assert "strategist" in nodes
    assert "__start__" in nodes
    assert "__end__" in nodes

def test_pipeline_runs_with_mocked_api():
    """Full pipeline produces results with mocked API."""
    profiler_response = json.dumps({
        "skills": [{"name": "Python", "category": "language", "proficiency": "advanced"}] * 5,
        "archetype": "Engineer",
        "years_experience": 5,
        "strengths": ["Python"],
        "current_level": "senior",
        "transferable_skills": ["Python"],
    })

    gap_response = json.dumps({
        "readiness_score": 70,
        "target_role": "Staff Engineer",
        "market_insights": "Market is strong.",
        "matched_skills": [{"name": "Python", "current": "advanced", "required": "advanced", "status": "met"}],
        "gaps": [{"skill": "System Design", "importance": "critical", "found_in_jds": 5, "estimated_hours": 30, "resource": {"type": "course", "name": "System Design Course", "url": "https://youtube.com/results?search_query=system+design"}}],
        "summary": "Good foundation, needs system design."
    })

    strategy_response = json.dumps({
        "phases": [
            {"name": "Phase 1", "days": "1-14", "focus": "Foundations", "tasks": [{"task": "Study system design", "hours": 15, "priority": "critical", "why": "Key gap"}]},
            {"name": "Phase 2", "days": "15-30", "focus": "Practice", "tasks": [{"task": "Build project", "hours": 20, "priority": "high", "why": "Portfolio"}]},
        ],
        "priority_stack": ["System Design", "Architecture"],
        "skip_list": ["Frontend"],
        "portfolio_projects": [{"project": "Distributed cache", "addresses_gap": "System Design", "estimated_hours": 25}],
        "weekly_hours_needed": 15,
        "ready_by_date": "2026-06-15",
    })

    with patch('services.claude_client.ClaudeClient') as MockAPI, \
         patch('services.job_scraper.JobScraper') as MockScraper:

        # All nodes use the same ClaudeClient, so cycle through responses
        MockAPI.return_value.chat.side_effect = [profiler_response, gap_response, strategy_response]
        MockScraper.return_value.scrape.return_value = [{"title": "Job", "description": "Req: Python"}]
        MockScraper.return_value.extract_requirements.return_value = ["Req: Python"]

        from graph.pipeline import build_pipeline
        pipeline = build_pipeline()

        result = pipeline.invoke({
            "resume_text": "Senior Engineer. 5 years. Skills: Python, AWS, Docker.",
            "target_role": "Staff Engineer",
            "target_location": "Remote",
            "errors": [],
            "retry_count": 0,
            "node_messages": [],
            "current_node": "",
            "scraped_jobs": [],
            "jd_snippets": [],
            "profiler_confidence": 0.0,
            "strategy_valid": True,
        })

    assert result["profiler_result"] is not None
    assert result["gap_analysis"] is not None
    assert result["strategy"] is not None
    assert result["profiler_confidence"] > 0.3

def test_pipeline_handles_api_failure():
    """Pipeline produces fallback results when API fails."""
    with patch('services.claude_client.ClaudeClient') as MockAPI, \
         patch('services.job_scraper.JobScraper') as MockScraper:

        MockAPI.return_value.chat.side_effect = Exception("API down")
        MockScraper.return_value.scrape.return_value = []

        from graph.pipeline import build_pipeline
        pipeline = build_pipeline()

        result = pipeline.invoke({
            "resume_text": "Python developer. 3 years. Python, AWS, React, Docker, SQL.",
            "target_role": "Senior Engineer",
            "target_location": "Remote",
            "errors": [],
            "retry_count": 0,
            "node_messages": [],
            "current_node": "",
            "scraped_jobs": [],
            "jd_snippets": [],
            "profiler_confidence": 0.0,
            "strategy_valid": True,
        })

    # Should still have profiler result (local parser)
    assert result["profiler_result"] is not None
    skills = result["profiler_result"].get("skills", [])
    assert len(skills) >= 2  # Python, AWS at minimum
    # Should have fallback gap analysis
    assert result["gap_analysis"] is not None
    # Should have fallback strategy
    assert result["strategy"] is not None
    # Should have accumulated errors
    assert len(result["errors"]) > 0
