"""
MiMo (Xiaomi) reasoning client — replaces ChatGPT Codex.

Endpoint: https://api.xiaomimimo.com/v1 (OpenAI-compatible)
Model:    mimo-v2.5-pro
Auth:     MIMO_API_KEY env var

Used by:
  - CodingPipeline (core implementation stage)
  - Anywhere a sturdy reasoning model is needed without paying for GPT-4o
"""

import os
import asyncio
from typing import Optional, List, Dict

from openai import OpenAI
from dotenv import load_dotenv

from src.core.time_context import TimeContext
from src.core.api_security import sanitize_error


class MimoClient:
    """
    Open-source flagship coding brain (default: Qwen 3.8 27B via Groq, free & open-weight).
    OpenAI-compatible API surface with automatic provider-key alignment so URLs
    and API keys never mismatch.
    """

    DEFAULT_MODEL = os.getenv("APEX_CODING_MODEL", "qwen/qwen3.8-27b")
    DEFAULT_BASE_URL = "https://api.groq.com/openai/v1"
    XIAOMI_BASE_URL = "https://api.xiaomimimo.com/v1"

    DEFAULT_SYSTEM = (
        "You are APEX's core open-source code-implementation and creative engineering brain "
        "(Qwen 3.8 27B). Write top-1% production-grade code and craft-first interfaces. "
        "No fluff unless asked. Match existing code style and conventions."
    )

    def __init__(
        self,
        model: Optional[str] = None,
        base_url: Optional[str] = None,
        api_key_env: Optional[str] = None,
        thinking: bool = False,
    ):
        load_dotenv()

        nvidia_key = os.getenv("NVIDIA_API_KEY")
        mimo_key = os.getenv("MIMO_API_KEY")
        groq_key = os.getenv("GROQ_API_KEY")
        openrouter_key = os.getenv("OPENROUTER_API_KEY")

        self.is_nvidia = False
        self.is_xiaomi_mimo = False

        if base_url or api_key_env:
            chosen_url = base_url or self.DEFAULT_BASE_URL
            env_name = api_key_env or (
                "GROQ_API_KEY" if "groq.com" in chosen_url
                else "NVIDIA_API_KEY" if "nvidia.com" in chosen_url
                else "OPENROUTER_API_KEY" if "openrouter.ai" in chosen_url
                else "MIMO_API_KEY"
            )
            self.model = model or self.DEFAULT_MODEL
            self.base_url = chosen_url
            self.api_key = os.getenv(env_name)
            self.is_nvidia = "nvidia.com" in chosen_url
            self.is_xiaomi_mimo = "xiaomimimo.com" in chosen_url
        elif os.getenv("USE_NVIDIA_MIMO", "0") == "1" and nvidia_key and nvidia_key.strip():
            self.model = model or "minimaxai/minimax-m3.1-flash"
            self.base_url = "https://integrate.api.nvidia.com/v1"
            self.api_key = nvidia_key
            self.is_nvidia = True
        elif os.getenv("USE_XIAOMI_MIMO", "0") == "1" and mimo_key and mimo_key.strip():
            self.model = model or "mimo-v2.5-pro"
            self.base_url = self.XIAOMI_BASE_URL
            self.api_key = mimo_key
            self.is_xiaomi_mimo = True
        elif groq_key and groq_key.strip():
            self.model = model or self.DEFAULT_MODEL
            self.base_url = self.DEFAULT_BASE_URL
            self.api_key = groq_key
        elif nvidia_key and nvidia_key.strip():
            self.model = model or "minimaxai/minimax-m3.1-flash"
            self.base_url = "https://integrate.api.nvidia.com/v1"
            self.api_key = nvidia_key
            self.is_nvidia = True
        elif openrouter_key and openrouter_key.strip():
            self.model = model or "nvidia/nemotron-3-ultra-550b-a55b:free"
            self.base_url = "https://openrouter.ai/api/v1"
            self.api_key = openrouter_key
        else:
            self.model = model or self.DEFAULT_MODEL
            self.base_url = self.DEFAULT_BASE_URL
            self.api_key = None

        self.thinking = thinking
        self.client: Optional[OpenAI] = None
        if self.api_key:
            self.client = OpenAI(api_key=self.api_key, base_url=self.base_url)

    @property
    def is_online(self) -> bool:
        return self.client is not None

    def _build_messages(
        self, prompt: str, system_prompt: Optional[str] = None
    ) -> List[Dict[str, str]]:
        sys_msg = system_prompt or self.DEFAULT_SYSTEM
        # Always inject time context so MiMo never hallucinates the date.
        sys_msg = f"{TimeContext.system_prefix()}\n{sys_msg}"
        return [
            {"role": "system", "content": sys_msg},
            {"role": "user", "content": prompt},
        ]

    def get_completion(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        max_tokens: int = 1024,
        temperature: float = 1.0,
        top_p: float = 0.95,
    ) -> str:
        if not self.client:
            return "[Client Offline] API key missing."
        try:
            kwargs = {
                "model": self.model,
                "messages": self._build_messages(prompt, system_prompt),
                "temperature": temperature,
                "top_p": top_p,
                "stream": False,
            }
            if self.is_nvidia:
                kwargs["max_tokens"] = max_tokens
                kwargs["seed"] = 42
            elif self.is_xiaomi_mimo:
                kwargs["max_completion_tokens"] = max_tokens
                kwargs["frequency_penalty"] = 0
                kwargs["presence_penalty"] = 0
                kwargs["extra_body"] = {
                    "thinking": {"type": "enabled" if self.thinking else "disabled"}
                }
            else:
                kwargs["max_tokens"] = max_tokens
                
            completion = self.client.chat.completions.create(**kwargs)
            from src.core.safe_utils import safe_choice_content
            return safe_choice_content(completion)
        except Exception as e:
            return f"[Client error] {sanitize_error(e)}"

    async def aget_completion(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        max_tokens: int = 1024,
        temperature: float = 1.0,
        top_p: float = 0.95,
    ) -> str:
        from src.core.safe_utils import safe_running_loop
        loop = safe_running_loop()
        return await loop.run_in_executor(
            None,
            lambda: self.get_completion(
                prompt, system_prompt, max_tokens, temperature, top_p
            ),
        )

    def stream_completion(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        max_tokens: int = 1024,
        temperature: float = 1.0,
        top_p: float = 0.95,
    ):
        if not self.client:
            yield "[Client Offline]"
            return
        try:
            kwargs = {
                "model": self.model,
                "messages": self._build_messages(prompt, system_prompt),
                "temperature": temperature,
                "top_p": top_p,
                "stream": True,
            }
            if self.is_nvidia:
                kwargs["max_tokens"] = max_tokens
                kwargs["seed"] = 42
            elif self.is_xiaomi_mimo:
                kwargs["max_completion_tokens"] = max_tokens
                kwargs["extra_body"] = {
                    "thinking": {"type": "enabled" if self.thinking else "disabled"}
                }
            else:
                kwargs["max_tokens"] = max_tokens
                
            stream = self.client.chat.completions.create(**kwargs)
            for chunk in stream:
                if not getattr(chunk, "choices", None) or len(chunk.choices) == 0:
                    continue
                delta = chunk.choices[0].delta
                if getattr(delta, "content", None) is not None:
                    yield delta.content
        except Exception as e:
            yield f"[Client stream error] {sanitize_error(e)}"
