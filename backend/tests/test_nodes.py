"""Tests for graph/nodes/."""
import json
from unittest.mock import patch, MagicMock

def _make_state(**overrides):
    """Create a minimal valid state."""
    base = {
        "resume_text": "Senior Engineer with 5 years experience. Skills: Python, AWS, Docker.",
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
    }
    base.update(overrides)
    return base

def test_profiler_node_with_api():
    """Profiler node extracts skills via API."""
    mock_response = json.dumps({
        "skills": [
            {"name": "Python", "category": "language", "proficiency": "advanced"},
            {"name": "AWS", "category": "cloud", "proficiency": "advanced"},
            {"name": "Docker", "category": "tool", "proficiency": "intermediate"},
        ],
        "archetype": "Backend Specialist",
        "years_experience": 5,
        "strengths": ["Cloud architecture", "Backend systems"],
        "current_level": "senior",
        "transferable_skills": ["Python", "AWS"],
    })

    with patch('services.claude_client.ClaudeClient') as MockClient:
        MockClient.return_value.chat.return_value = mock_response
        from graph.nodes.profiler import profiler_node
        result = profiler_node(_make_state())

    assert result["profiler_result"] is not None
    assert len(result["profiler_result"]["skills"]) == 3
    assert result["profiler_confidence"] > 0.5
    assert len(result["node_messages"]) > 0

def test_profiler_node_api_failure_falls_back():
    """Profiler falls back to local parsing when API fails."""
    with patch('services.claude_client.ClaudeClient') as MockClient:
        MockClient.return_value.chat.side_effect = Exception("API down")
        from graph.nodes.profiler import profiler_node
        result = profiler_node(_make_state())

    # Should still extract skills via local parser
    assert result["profiler_result"] is not None
    skills = result["profiler_result"].get("skills", [])
    assert len(skills) >= 2  # At least Python, AWS from the resume text
    assert result["profiler_confidence"] > 0
    assert len(result["errors"]) > 0

def test_profiler_validator_fixes_invalid_level():
    """Validator corrects invalid current_level."""
    from graph.nodes.profiler_validator import profiler_validator_node
    state = _make_state(
        profiler_result={"skills": [{"name": "Python"}] * 5, "years_experience": 5, "current_level": "expert", "archetype": "Test"},
        profiler_confidence=0.8,
    )
    result = profiler_validator_node(state)
    assert result["profiler_result"]["current_level"] in ("junior", "mid", "senior", "staff", "principal")

def test_profiler_validator_clamps_years():
    """Validator clamps years_experience to 0-50."""
    from graph.nodes.profiler_validator import profiler_validator_node
    state = _make_state(
        profiler_result={"skills": [{"name": "Python"}] * 5, "years_experience": 100, "current_level": "senior", "archetype": "Test"},
        profiler_confidence=0.8,
    )
    result = profiler_validator_node(state)
    assert result["profiler_result"]["years_experience"] <= 50

def test_job_scraper_node_returns_state():
    """Job scraper node returns scraped_jobs and jd_snippets."""
    with patch('services.job_scraper.JobScraper') as MockScraper:
        MockScraper.return_value.scrape.return_value = [
            {"title": "Engineer", "company": "Test Co", "description": "Requirements: Python, AWS"}
        ]
        MockScraper.return_value.extract_requirements.return_value = ["Requirements: Python, AWS"]
        from graph.nodes.job_scraper import job_scraper_node
        result = job_scraper_node(_make_state())

    assert len(result["scraped_jobs"]) == 1
    assert len(result["jd_snippets"]) == 1

def test_strategy_validator_detects_empty_phases():
    """Strategy validator rejects empty phases."""
    from graph.nodes.strategy_validator import strategy_validator_node
    state = _make_state(strategy={"phases": [], "weekly_hours_needed": 15, "priority_stack": ["Python"]})
    result = strategy_validator_node(state)
    assert result["strategy_valid"] == False
