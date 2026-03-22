"""Tests for dspy_modules/metrics.py."""
from unittest.mock import MagicMock

from dspy_modules.metrics import profiler_metric, gap_analysis_metric, strategy_metric, resume_eval_metric

def _mock_prediction(**kwargs):
    m = MagicMock()
    for k, v in kwargs.items():
        setattr(m, k, v)
    return m

def _mock_example(**kwargs):
    m = MagicMock()
    for k, v in kwargs.items():
        setattr(m, k, v)
    return m

def test_profiler_metric_good_output():
    example = _mock_example(resume_text="Python developer with 5 years experience in Python, AWS, Docker")
    prediction = _mock_prediction(
        skills=[{"name": "Python"}, {"name": "AWS"}, {"name": "Docker"}, {"name": "Linux"}, {"name": "Git"}],
        current_level="senior",
        years_experience=5,
        archetype="Backend Specialist",
        strengths=["Python", "AWS", "Docker"],
    )
    score = profiler_metric(example, prediction)
    assert score >= 0.7

def test_profiler_metric_poor_output():
    example = _mock_example(resume_text="Test resume")
    prediction = _mock_prediction(
        skills=[],
        current_level="invalid",
        years_experience=-1,
        archetype="",
        strengths=[],
    )
    score = profiler_metric(example, prediction)
    assert score < 0.3

def test_gap_metric_consistent_scores():
    example = _mock_example()
    prediction = _mock_prediction(
        readiness_score=70,
        gaps=[{"skill": "ML", "importance": "critical", "resource": {"name": "Course"}}],
        matched_skills=[{"name": "Python"}, {"name": "AWS"}, {"name": "Docker"}],
        market_insights="The market is shifting towards AI-first engineering roles with strong demand for ML skills.",
        summary="You have a solid foundation in backend engineering with good cloud skills. Key gap is ML.",
    )
    score = gap_analysis_metric(example, prediction)
    assert score >= 0.5

def test_strategy_metric_good():
    example = _mock_example()
    prediction = _mock_prediction(
        phases=[
            {"tasks": [1, 2, 3]},
            {"tasks": [1, 2, 3]},
            {"tasks": [1, 2, 3, 4]},
        ],
        weekly_hours_needed=15,
        priority_stack=["ML", "System Design", "Leadership"],
        portfolio_projects=[{"project": "P1"}, {"project": "P2"}],
        ready_by_date="2026-06-15",
    )
    score = strategy_metric(example, prediction)
    assert score >= 0.7

def test_resume_eval_metric_consistent():
    example = _mock_example()
    prediction = _mock_prediction(
        ats_score=70,
        format_score=65,
        content_score=72,
        overall_score=69,
        sections=[{"name": "Contact"}, {"name": "Summary"}, {"name": "Experience"}, {"name": "Skills"}],
        suggestions=["Add metrics", "Quantify achievements", "Add keywords"],
        issues=[{"severity": "warning", "text": "Missing quantification"}],
        missing_keywords=["ML", "Python"],
        summary="Good resume with room for improvement in quantification.",
    )
    score = resume_eval_metric(example, prediction)
    assert score >= 0.6
