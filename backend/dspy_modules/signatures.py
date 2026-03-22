import dspy

class ProfileResume(dspy.Signature):
    """Analyze a candidate's resume and extract a structured skill profile. You are an expert talent analyst who thinks like a senior recruiter at Google or Meta."""
    resume_text: str = dspy.InputField(desc="Full resume text or quick profile description")
    target_role: str = dspy.InputField(desc="The role the candidate is targeting", default="")

    skills: list = dspy.OutputField(desc="List of dicts with keys: name (str), category (str: language/framework/tool/cloud/database/ai_ml/data/methodology/product/soft_skill), proficiency (str: beginner/intermediate/advanced/expert)")
    archetype: str = dspy.OutputField(desc="Career archetype label, e.g. 'AI Product Leader', 'Full-Stack Generalist'")
    years_experience: int = dspy.OutputField(desc="Total years of professional experience as integer")
    strengths: list = dspy.OutputField(desc="Top 3-5 key strengths as list of strings")
    current_level: str = dspy.OutputField(desc="Exactly one of: junior, mid, senior, staff, principal")
    transferable_skills: list = dspy.OutputField(desc="Skills that transfer well to other roles, as list of strings")

class AnalyzeGaps(dspy.Signature):
    """Compare a candidate's skills against real job requirements to identify gaps. You are a hiring intelligence expert with access to real job market data."""
    profile_summary: str = dspy.InputField(desc="Candidate's skill profile summary text")
    jd_snippets: str = dspy.InputField(desc="Concatenated job description requirement snippets from real postings")
    target_role: str = dspy.InputField(desc="The target role")

    readiness_score: int = dspy.OutputField(desc="0-100 readiness percentage for the target role")
    matched_skills: list = dspy.OutputField(desc="List of dicts with: name, current (proficiency), required (proficiency), status (met/partial/missing)")
    gaps: list = dspy.OutputField(desc="List of dicts with: skill, importance (critical/high/medium/low), found_in_jds (int), estimated_hours (int), resource (dict with type/name/url using verified search URLs only)")
    market_insights: str = dspy.OutputField(desc="1-2 sentence summary of what the market wants")
    summary: str = dspy.OutputField(desc="2-3 sentence plain-English assessment")

class CreateStrategy(dspy.Signature):
    """Create a phased upskilling strategy. You are a world-class career coach who gives hyper-specific, actionable advice, not generic recommendations."""
    profile_summary: str = dspy.InputField(desc="Candidate's profile summary")
    gap_summary: str = dspy.InputField(desc="Gap analysis summary with specific gaps and scores")
    readiness_score: int = dspy.InputField(desc="Current readiness score 0-100")

    phases: list = dspy.OutputField(desc="List of phase dicts: name, days (str like '1-14'), focus, tasks (list of {task, hours, priority, why})")
    priority_stack: list = dspy.OutputField(desc="Skills ordered by priority, most important first")
    skip_list: list = dspy.OutputField(desc="Skills the candidate should skip for now")
    portfolio_projects: list = dspy.OutputField(desc="Project suggestions: {project, addresses_gap, estimated_hours}")
    weekly_hours_needed: int = dspy.OutputField(desc="Realistic weekly hours needed (10-25 typical)")
    ready_by_date: str = dspy.OutputField(desc="Estimated ready date as YYYY-MM-DD string")

class EvaluateResume(dspy.Signature):
    """Evaluate a resume's ATS compatibility, format quality, and content effectiveness. You are an expert resume reviewer who has screened thousands of resumes for top tech companies."""
    resume_text: str = dspy.InputField(desc="Full resume text")
    target_role: str = dspy.InputField(desc="Target role for keyword analysis", default="")

    ats_score: int = dspy.OutputField(desc="0-100 ATS compatibility score")
    format_score: int = dspy.OutputField(desc="0-100 format/structure/readability score")
    content_score: int = dspy.OutputField(desc="0-100 content quality/impact score")
    overall_score: int = dspy.OutputField(desc="0-100 weighted overall score, roughly average of sub-scores")
    sections: list = dspy.OutputField(desc="List of {name, status (good/warning/missing), feedback}")
    issues: list = dspy.OutputField(desc="List of {severity (critical/warning/info), text}")
    suggestions: list = dspy.OutputField(desc="Specific improvement suggestions as strings")
    missing_keywords: list = dspy.OutputField(desc="Keywords to add for the target role")
    summary: str = dspy.OutputField(desc="2-3 sentence overall assessment")
