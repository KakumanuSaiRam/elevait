import dspy
from dspy_modules.signatures import ProfileResume, AnalyzeGaps, CreateStrategy, EvaluateResume

class ProfilerModule(dspy.Module):
    def __init__(self):
        self.profile = dspy.ChainOfThought(ProfileResume)

    def forward(self, resume_text, target_role=""):
        result = self.profile(resume_text=resume_text, target_role=target_role)

        dspy.Assert(
            len(result.skills) >= 3,
            "Must extract at least 3 skills from any resume"
        )
        dspy.Assert(
            result.current_level in ("junior", "mid", "senior", "staff", "principal"),
            f"current_level must be valid, got: {result.current_level}"
        )
        dspy.Assert(
            0 <= result.years_experience <= 50,
            f"years_experience must be 0-50, got: {result.years_experience}"
        )
        dspy.Assert(
            len(result.archetype) > 0,
            "archetype must not be empty"
        )
        return result

class GapAnalystModule(dspy.Module):
    def __init__(self):
        self.analyze = dspy.ChainOfThought(AnalyzeGaps)

    def forward(self, profile_summary, jd_snippets, target_role):
        result = self.analyze(
            profile_summary=profile_summary,
            jd_snippets=jd_snippets,
            target_role=target_role
        )

        dspy.Assert(
            0 <= result.readiness_score <= 100,
            f"readiness_score must be 0-100, got: {result.readiness_score}"
        )
        dspy.Assert(
            not (result.readiness_score > 80 and len(result.gaps) > 5),
            "High readiness (>80) with many gaps (>5) is contradictory"
        )
        dspy.Assert(
            not (result.readiness_score < 30 and len(result.gaps) == 0),
            "Low readiness (<30) with zero gaps is contradictory"
        )
        dspy.Assert(
            len(result.summary) > 20,
            "Summary must be substantive, not empty"
        )
        return result

class StrategistModule(dspy.Module):
    def __init__(self):
        self.strategize = dspy.ChainOfThought(CreateStrategy)

    def forward(self, profile_summary, gap_summary, readiness_score):
        result = self.strategize(
            profile_summary=profile_summary,
            gap_summary=gap_summary,
            readiness_score=readiness_score
        )

        dspy.Assert(
            len(result.phases) >= 2,
            "Strategy must have at least 2 phases"
        )
        dspy.Assert(
            5 <= result.weekly_hours_needed <= 40,
            f"weekly_hours must be 5-40, got: {result.weekly_hours_needed}"
        )
        dspy.Assert(
            len(result.priority_stack) >= 2,
            "Priority stack must have at least 2 items"
        )
        return result

class ResumeEvalModule(dspy.Module):
    def __init__(self):
        self.evaluate = dspy.ChainOfThought(EvaluateResume)

    def forward(self, resume_text, target_role=""):
        result = self.evaluate(resume_text=resume_text, target_role=target_role)

        # Score range checks
        for field in ['ats_score', 'format_score', 'content_score', 'overall_score']:
            val = getattr(result, field, -1)
            dspy.Assert(0 <= val <= 100, f"{field} must be 0-100, got: {val}")

        # Consistency
        sub_avg = (result.ats_score + result.format_score + result.content_score) / 3
        dspy.Assert(
            abs(result.overall_score - sub_avg) < 15,
            f"Overall score ({result.overall_score}) should be roughly average of sub-scores ({sub_avg:.0f})"
        )

        # Critical issues align with scores
        critical = [i for i in result.issues if isinstance(i, dict) and i.get("severity") == "critical"]
        dspy.Assert(
            not (result.overall_score > 75 and len(critical) >= 3),
            "Score >75 should not have 3+ critical issues"
        )

        return result
