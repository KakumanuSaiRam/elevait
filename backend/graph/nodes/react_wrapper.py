"""
ReAct reasoning wrapper -- wraps each LLM call with explicit
Thought -> Action -> Observation -> Confidence reasoning.

Instead of a single LLM call, each agent now reasons about its analysis
before producing output, and self-rates its confidence.
"""

import re
import json
import logging

logger = logging.getLogger(__name__)

REACT_SUFFIX = """

Before producing your final JSON output, follow this reasoning process:

## Thought
State what you're analyzing and your approach. What specific aspects of the input are you focusing on?

## Action
Perform the analysis based on the input data.

## Observation
After generating your analysis, review it critically:
- Are all claims supported by the input?
- Do numbers and scores make logical sense?
- Is anything missing or contradictory?

## Confidence
Rate your confidence (0-100):
CONFIDENCE: [number]
REASON: [brief explanation]

Then output the final JSON.
"""


def react_call(client, system_prompt: str, user_message: str, temperature: float = 0.25) -> tuple:
    """
    Make a ReAct-style LLM call with explicit reasoning.

    Appends the REACT_SUFFIX to the system prompt so the LLM reasons
    step-by-step before producing JSON output.

    Returns:
        (parsed_json_dict, confidence_score, raw_response)
    """
    enhanced_prompt = system_prompt + REACT_SUFFIX

    raw = client.chat(
        system_prompt=enhanced_prompt,
        user_message=user_message,
        temperature=temperature,
        max_tokens=6000,  # Extra tokens for reasoning
    )

    # Extract confidence
    confidence = 70  # default
    conf_match = re.search(r'CONFIDENCE:\s*(\d+)', raw)
    if conf_match:
        confidence = min(100, max(0, int(conf_match.group(1))))

    # Extract reason
    reason = ""
    reason_match = re.search(r'REASON:\s*(.+?)(?:\n|$)', raw)
    if reason_match:
        reason = reason_match.group(1).strip()

    # Extract JSON (last JSON object in the response)
    json_str = _extract_json(raw)
    try:
        data = json.loads(json_str)
    except json.JSONDecodeError:
        logger.warning("Failed to parse JSON from ReAct response, falling back to empty dict")
        data = {}

    logger.info(
        "ReAct call: confidence=%d, reason=%s, json_keys=%s",
        confidence, reason[:80] if reason else "(none)", list(data.keys())[:5],
    )

    return data, confidence, raw


def _extract_json(text: str) -> str:
    """Extract the last complete JSON object from text that may contain reasoning."""
    # Strip markdown code fences
    text = re.sub(r"```(?:json)?\s*", "", text)
    text = re.sub(r"```", "", text)

    # Find the last complete JSON object
    last_start = text.rfind("{")
    if last_start == -1:
        return "{}"

    # Find matching closing brace
    depth = 0
    for i in range(last_start, len(text)):
        if text[i] == '{':
            depth += 1
        elif text[i] == '}':
            depth -= 1
        if depth == 0:
            return text[last_start:i + 1]

    # Fallback: find from first { to last }
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1:
        return text[start:end + 1]

    return "{}"
