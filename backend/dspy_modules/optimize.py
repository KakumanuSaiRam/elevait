"""
Offline DSPy optimization script.
Run: cd backend && python -m dspy_modules.optimize

This produces optimized artifacts in dspy_modules/artifacts/
Requires: dev sets in dspy_modules/devsets/
"""
import os
import sys
import json
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def load_devset(path):
    """Load a dev set from JSON file."""
    import dspy
    if not os.path.exists(path):
        logger.warning("Dev set not found: %s", path)
        return []
    with open(path) as f:
        data = json.load(f)
    return [dspy.Example(**item).with_inputs(*[k for k in item.keys() if not k.startswith("expected_")]) for item in data]

def main():
    import dspy
    from dotenv import load_dotenv
    load_dotenv(os.path.join(os.path.dirname(__file__), '../.env'))

    api_url = os.getenv("TRUEFOUNDRY_API_URL", "")
    api_key = os.getenv("TRUEFOUNDRY_API_KEY", "")
    model_name = os.getenv("claude_4_5_model", "")

    if not all([api_url, api_key, model_name]):
        logger.error("Missing env vars. Set TRUEFOUNDRY_API_URL, TRUEFOUNDRY_API_KEY, claude_4_5_model")
        sys.exit(1)

    # Strip /chat/completions if present
    base_url = api_url
    if base_url.endswith("/chat/completions"):
        base_url = base_url[:-len("/chat/completions")]

    lm = dspy.LM(
        model=f"openai/{model_name}",
        api_base=base_url,
        api_key=api_key,
        temperature=0.2,
        max_tokens=4096,
    )
    dspy.configure(lm=lm)

    from dspy_modules.modules import ProfilerModule, GapAnalystModule, StrategistModule, ResumeEvalModule
    from dspy_modules.metrics import profiler_metric, gap_analysis_metric, strategy_metric, resume_eval_metric

    artifacts_dir = os.path.join(os.path.dirname(__file__), "artifacts")
    os.makedirs(artifacts_dir, exist_ok=True)

    configs = [
        ("profiler", ProfilerModule, profiler_metric, "dspy_modules/devsets/profiler_dev.json"),
        ("gap_analyst", GapAnalystModule, gap_analysis_metric, "dspy_modules/devsets/gap_dev.json"),
        ("strategist", StrategistModule, strategy_metric, "dspy_modules/devsets/strategy_dev.json"),
        ("resume_eval", ResumeEvalModule, resume_eval_metric, "dspy_modules/devsets/resume_dev.json"),
    ]

    for name, module_cls, metric, devset_path in configs:
        devset = load_devset(devset_path)
        if not devset:
            logger.warning("Skipping %s — no dev set", name)
            continue

        logger.info("Optimizing %s with %d examples...", name, len(devset))
        try:
            optimizer = dspy.MIPROv2(metric=metric, auto="light")  # light for faster iteration
            optimized = optimizer.compile(module_cls(), trainset=devset)
            save_path = os.path.join(artifacts_dir, f"{name}_optimized")
            optimized.save(save_path)
            logger.info("Saved optimized %s to %s", name, save_path)
        except Exception as e:
            logger.error("Failed to optimize %s: %s", name, e)

if __name__ == "__main__":
    main()
