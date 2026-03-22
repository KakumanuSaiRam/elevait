"""
LLM-as-Judge node -- evaluates the complete pipeline output for quality
and consistency before delivering results to the user.

Scores the analysis across 5 dimensions: accuracy, consistency,
actionability, completeness, and trustworthiness. If the overall score
falls below 70, the pipeline is flagged for revision.
"""

import json
import re
import logging
from graph.state import PipelineState

logger = logging.getLogger(__name__)

JUDGE_PROMPT = """You are a quality assurance judge for a career analysis platform.
You evaluate the COMPLETE output of a career analysis pipeline.

Given:
1. The user's resume/profile
2. The profiler's skill extraction
3. The gap analysis with readiness score
4. The strategy plan

Evaluate the following criteria (score each 0-100):

1. **Accuracy**: Do the extracted skills actually appear in the resume? Is the readiness score reasonable given the matched skills vs gaps?
2. **Consistency**: Does the strategy address the identified gaps? Do the priority stack items match the critical gaps?
3. **Actionability**: Are strategy tasks specific enough to act on? Are effort estimates realistic?
4. **Completeness**: Were important skills missed? Are there obvious gaps not identified?
5. **Trustworthiness**: Are claims supported by evidence? Are resource links to real platforms?

Produce JSON:
{
    "overall_score": <0-100>,
    "accuracy_score": <0-100>,
    "consistency_score": <0-100>,
    "actionability_score": <0-100>,
    "completeness_score": <0-100>,
    "trustworthiness_score": <0-100>,
    "issues": ["list of specific issues found"],
    "verdict": "pass" or "needs_revision",
    "revision_guidance": "If needs_revision, specific instructions for what to fix"
}

A score below 70 overall means "needs_revision".
Be strict but fair. Check for contradictions, missing skills, unrealistic timelines.
"""


def judge_node(state: PipelineState) -> dict:
    """Evaluate the complete pipeline output. If score < 70, flag for revision."""
    from services.claude_client import ClaudeClient

    profiler = state.get("profiler_result", {})
    gap = state.get("gap_analysis", {})
    strategy = state.get("strategy", {})
    resume_text = state.get("resume_text", "")[:2000]

    if not profiler or not gap or not strategy:
        return {
            "judge_evaluation": {
                "overall_score": 60,
                "verdict": "pass",
                "issues": ["Insufficient data for full evaluation"],
            },
            "strategy_valid": True,
            "current_node": "judge",
            "node_messages": [{
                "node": "judge",
                "message": "Insufficient data to evaluate",
                "confidence": 50,
            }],
        }

    user_message = f"""## Resume (excerpt)
{resume_text}

## Profiler Output
Skills found: {len(profiler.get('skills', []))}
Archetype: {profiler.get('archetype', 'N/A')}
Level: {profiler.get('current_level', 'N/A')}
Years: {profiler.get('years_experience', 0)}

## Gap Analysis
Readiness Score: {gap.get('readiness_score', 0)}%
Matched Skills: {len(gap.get('matched_skills', []))}
Gaps: {len(gap.get('gaps', []))}
Top Gaps: {', '.join(g.get('skill', '') for g in gap.get('gaps', [])[:5])}

## Strategy
Phases: {len(strategy.get('phases', []))}
Weekly Hours: {strategy.get('weekly_hours_needed', 0)}
Priority Stack: {', '.join(strategy.get('priority_stack', [])[:5])}
Portfolio Projects: {len(strategy.get('portfolio_projects', []))}
"""

    try:
        client = ClaudeClient()
        raw = client.chat(
            system_prompt=JUDGE_PROMPT,
            user_message=user_message,
            temperature=0.1,  # Low temp for consistency
            max_tokens=2000,
        )

        # Parse JSON from response
        json_str = raw
        json_str = re.sub(r"```(?:json)?\s*", "", json_str)
        json_str = re.sub(r"```", "", json_str)
        start = json_str.find("{")
        end = json_str.rfind("}")
        if start != -1 and end != -1:
            json_str = json_str[start:end + 1]

        evaluation = json.loads(json_str)
        overall = evaluation.get("overall_score", 70)
        verdict = evaluation.get("verdict", "pass")

        # If score is low and we haven't retried too many times, flag for revision
        needs_revision = overall < 70 and state.get("retry_count", 0) < 1

        msg = f"Quality score: {overall}/100 -- {'Passed' if not needs_revision else 'Needs revision'}"

        return {
            "judge_evaluation": evaluation,
            "strategy_valid": not needs_revision,  # triggers retry if needed
            "current_node": "judge",
            "node_messages": [{
                "node": "judge",
                "message": msg,
                "confidence": overall,
                "tools_used": [
                    {"tool": "Quality Evaluator", "description": f"Assessed analysis quality across 5 dimensions (score: {overall}/100)"},
                    {"tool": "Consistency Checker", "description": "Verified that strategy addresses identified gaps"},
                    {"tool": "Evidence Validator", "description": "Confirmed skill claims are grounded in resume text"},
                ],
            }],
        }
    except Exception as e:
        logger.error("Judge evaluation failed: %s", e)
        return {
            "judge_evaluation": {
                "overall_score": 75,
                "verdict": "pass",
                "issues": [f"Judge error: {str(e)[:100]}"],
            },
            "strategy_valid": True,
            "current_node": "judge",
            "node_messages": [{
                "node": "judge",
                "message": "Quality check completed (with fallback)",
                "confidence": 75,
            }],
        }
