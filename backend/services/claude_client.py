"""
OpenAI-compatible client that talks to TrueFoundry's API endpoint.
"""

import os
import logging
from openai import OpenAI
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), '../../.env'))

logger = logging.getLogger(__name__)


class ClaudeClient:
    """Wrapper around the OpenAI SDK pointing at TrueFoundry."""

    def __init__(self):
        # Read URL: prefer TRUEFOUNDRY_API_URL, fall back to TRUEFOUNDRY_API_ENDPOINT
        raw_url = os.getenv("TRUEFOUNDRY_API_URL") or os.getenv("TRUEFOUNDRY_API_ENDPOINT", "")
        # The OpenAI SDK appends /chat/completions automatically, so strip it
        # from the base_url if the env var already includes it.
        base_url = raw_url.rstrip("/")
        if base_url.endswith("/chat/completions"):
            base_url = base_url[: -len("/chat/completions")]

        self.client = OpenAI(
            api_key=os.getenv("TRUEFOUNDRY_API_KEY", ""),
            base_url=base_url,
        )
        # Read model: prefer claude_4_5_model, fall back to TRUEFOUNDRY_MODEL_NAME
        self.model = os.getenv("claude_4_5_model") or os.getenv(
            "TRUEFOUNDRY_MODEL_NAME", "claude-sonnet-4-20250514"
        )
        logger.info(
            "ClaudeClient initialised  model=%s  base_url=%s",
            self.model,
            base_url or "(not set)",
        )

    def chat(
        self,
        system_prompt: str,
        user_message: str,
        temperature: float = 0.3,
        max_tokens: int = 4096,
    ) -> str:
        """Send a single-turn chat request and return the assistant text."""
        try:
            logger.debug(
                "ClaudeClient.chat  model=%s  temperature=%.2f  max_tokens=%d  user_msg_len=%d",
                self.model,
                temperature,
                max_tokens,
                len(user_message),
            )
            response = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_message},
                ],
                temperature=temperature,
                max_tokens=max_tokens,
            )
            content = response.choices[0].message.content
            logger.debug("ClaudeClient.chat  response_len=%d", len(content) if content else 0)
            return content or ""
        except Exception as exc:
            logger.error("ClaudeClient.chat failed: %s", exc, exc_info=True)
            raise

    def chat_multi(
        self,
        messages: list,
        temperature: float = 0.3,
        max_tokens: int = 4096,
    ) -> str:
        """Send a multi-turn conversation and return the assistant text."""
        try:
            response = self.client.chat.completions.create(
                model=self.model,
                messages=messages,
                temperature=temperature,
                max_tokens=max_tokens,
            )
            content = response.choices[0].message.content
            return content or ""
        except Exception as exc:
            logger.error("ClaudeClient.chat_multi failed: %s", exc, exc_info=True)
            raise
