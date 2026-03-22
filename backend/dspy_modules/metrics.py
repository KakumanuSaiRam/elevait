def profiler_metric(example, prediction, trace=None):
    """Score profiler output quality. Returns 0.0-1.0."""
    score = 0.0

    # Skills extraction quality
    skills = getattr(prediction, 'skills', []) or []
    if isinstance(skills, list):
        if len(skills) >= 8: score += 0.25
        elif len(skills) >= 5: score += 0.2
        elif len(skills) >= 3: score += 0.1

        # Are skills actually from the resume?
        resume_lower = (getattr(example, 'resume_text', '') or '').lower()
        if skills and resume_lower:
            matched = sum(1 for s in skills if isinstance(s, dict) and s.get("name", "").lower() in resume_lower)
            score += 0.25 * (matched / max(len(skills), 1))

    # Valid level
    level = getattr(prediction, 'current_level', '')
    if level in ("junior", "mid", "senior", "staff", "principal"):
        score += 0.15

    # Reasonable years
    years = getattr(prediction, 'years_experience', -1)
    if isinstance(years, (int, float)) and 0 <= years <= 50:
        score += 0.15

    # Has archetype
    archetype = getattr(prediction, 'archetype', '')
    if archetype and len(str(archetype)) > 3:
        score += 0.1

    # Has strengths
    strengths = getattr(prediction, 'strengths', []) or []
    if len(strengths) >= 3:
        score += 0.1

    return min(score, 1.0)

def gap_analysis_metric(example, prediction, trace=None):
    """Score gap analysis consistency and quality. Returns 0.0-1.0."""
    score = 0.0

    rs = getattr(prediction, 'readiness_score', -1)
    if isinstance(rs, (int, float)) and 0 <= rs <= 100:
        score += 0.15

    gaps = getattr(prediction, 'gaps', []) or []
    matched = getattr(prediction, 'matched_skills', []) or []

    # Consistency: gaps and score should align
    if isinstance(rs, (int, float)) and 0 <= rs <= 100:
        gap_count = len(gaps)
        matched_count = len(matched)
        total = gap_count + matched_count
        if total > 0:
            expected_ratio = matched_count / total
            actual_ratio = rs / 100
            if abs(expected_ratio - actual_ratio) < 0.3:
                score += 0.25

    # Market insights
    mi = getattr(prediction, 'market_insights', '')
    if mi and len(str(mi)) > 20:
        score += 0.15

    # Summary
    summary = getattr(prediction, 'summary', '')
    if summary and len(str(summary)) > 30:
        score += 0.15

    # Gaps have resources
    if gaps:
        with_resources = sum(1 for g in gaps if isinstance(g, dict) and g.get("resource", {}).get("name"))
        score += 0.15 * (with_resources / max(len(gaps), 1))

    # Gaps have importance levels
    if gaps:
        with_importance = sum(1 for g in gaps if isinstance(g, dict) and g.get("importance") in ("critical", "high", "medium", "low"))
        score += 0.15 * (with_importance / max(len(gaps), 1))

    return min(score, 1.0)

def strategy_metric(example, prediction, trace=None):
    """Score strategy quality. Returns 0.0-1.0."""
    score = 0.0

    phases = getattr(prediction, 'phases', []) or []
    if len(phases) >= 3: score += 0.2
    elif len(phases) >= 2: score += 0.1

    # Tasks in phases
    total_tasks = sum(len(p.get("tasks", []) if isinstance(p, dict) else []) for p in phases)
    if total_tasks >= 10: score += 0.2
    elif total_tasks >= 5: score += 0.1

    # Weekly hours reasonable
    wh = getattr(prediction, 'weekly_hours_needed', 0)
    if isinstance(wh, (int, float)) and 5 <= wh <= 40:
        score += 0.15

    # Priority stack
    ps = getattr(prediction, 'priority_stack', []) or []
    if len(ps) >= 3: score += 0.15

    # Portfolio projects
    pp = getattr(prediction, 'portfolio_projects', []) or []
    if len(pp) >= 2: score += 0.15

    # Ready by date
    rbd = getattr(prediction, 'ready_by_date', '')
    if rbd and len(str(rbd)) >= 8:
        score += 0.15

    return min(score, 1.0)

def resume_eval_metric(example, prediction, trace=None):
    """Score resume evaluation consistency. Returns 0.0-1.0."""
    score = 0.0

    # All scores in range
    for field in ['ats_score', 'format_score', 'content_score', 'overall_score']:
        val = getattr(prediction, field, -1)
        if isinstance(val, (int, float)) and 0 <= val <= 100:
            score += 0.08

    # Overall is roughly mean
    try:
        ats = getattr(prediction, 'ats_score', 50)
        fmt = getattr(prediction, 'format_score', 50)
        cnt = getattr(prediction, 'content_score', 50)
        overall = getattr(prediction, 'overall_score', 50)
        sub_avg = (ats + fmt + cnt) / 3
        if abs(overall - sub_avg) < 10:
            score += 0.18
    except (TypeError, ValueError):
        pass

    # Has sections
    sections = getattr(prediction, 'sections', []) or []
    if len(sections) >= 4: score += 0.15

    # Has suggestions
    suggestions = getattr(prediction, 'suggestions', []) or []
    if len(suggestions) >= 3: score += 0.15

    # Score/issues consistency
    try:
        issues = getattr(prediction, 'issues', []) or []
        critical = [i for i in issues if isinstance(i, dict) and i.get("severity") == "critical"]
        overall = getattr(prediction, 'overall_score', 50)
        if (overall < 50 and len(critical) >= 2) or (overall >= 70 and len(critical) <= 1):
            score += 0.12
    except Exception:
        pass

    return min(score, 1.0)
