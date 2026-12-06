import os
import json
import httpx
from typing import Dict, Any
from src.core.models import CodeSpec
from src.services.validation import CodeValidator
from src.models.mimo_path import MimoClient
from dotenv import load_dotenv


class CodingPipeline:
    """
    Upgraded Coding Pipeline (L5B).
    Stack:
      1. Architecture Spec    — Qwen 3.8 27B via Groq (fast open-source architect)
      2. Core Implementation  — Open-Source Coding Brain (Qwen 3.8 27B / MimoClient)
      3. Automated Validation — Gemini 3.8 Flash
    """

    def __init__(self):
        load_dotenv()
        self.mimo = MimoClient()
        self.openrouter_api_key = os.getenv("OPENROUTER_API_KEY")
        self.validator = CodeValidator(model_name="gemini-3.8-flash")

    async def _call_minimax(self, prompt: str) -> str:
        if self.mimo and self.mimo.is_online:
            out = await self.mimo.aget_completion(
                prompt,
                system_prompt="You are a top-1% software & UI architect. Output clean JSON only.",
                max_tokens=2048,
                temperature=0.3,
            )
            if out and not out.startswith("[Client"):
                return out
        if not self.openrouter_api_key:
            return "Spec Error: No coding brain or OPENROUTER_API_KEY configured."
        headers = {
            "Authorization": f"Bearer {self.openrouter_api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": "nvidia/nemotron-3-ultra-550b-a55b:free",
            "messages": [{"role": "user", "content": prompt}],
        }
        async with httpx.AsyncClient(timeout=30.0) as client:
            res = await client.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers=headers,
                json=payload,
            )
            data = res.json()
            from src.core.safe_utils import safe_json_loads
            choices = data.get("choices") or []
            if choices:
                return choices[0].get("message", {}).get("content", "") or ""
            return ""

    async def execute_task(self, task_description: str) -> Dict[str, Any]:
        """
        Pipeline:
          1. Architecture Spec (MiniMax 2.5)
          2. Core Implementation (Xiaomi MiMo v2.5-pro)
          3. Automated Validation (Gemini 2.5 Flash)
        """
        # STAGE 1: Architecture (MiniMax 2.5)
        spec_prompt = f"""
        Design an architecture for the following coding task.
        Detect the required tech stack from the description.
        TASK: {task_description}
        Output valid JSON matching:
        {{ "task_description": "...", "file_tree": [], "interfaces": [],
           "test_scenarios": [], "architecture_notes": "..." }}
        """
        spec_text = await self._call_minimax(spec_prompt)
        try:
            clean_json = spec_text.replace("```json", "").replace("```", "").strip()
            spec_dict = json.loads(clean_json)
        except Exception:
            spec_dict = {
                "task_description": task_description,
                "file_tree": ["main.py"],
                "interfaces": [],
                "test_scenarios": ["basic execution"],
                "architecture_notes": "Fallback architecture due to parsing error.",
            }
        spec = CodeSpec(**spec_dict)

        # STAGE 2: Core Implementation (Xiaomi MiMo v2.5-pro)
        impl_prompt = f"""
        Implement the following task based on this architectural spec:
        {spec.model_dump_json()}

        Requirements:
          - Follow professional standards for the target language.
          - If multiple files are involved, output them as fenced blocks with file headers.
          - Output ONLY code (no prose).
        """
        code = await self.mimo.aget_completion(
            impl_prompt,
            system_prompt=(
                "You are MiMo (Xiaomi) — APEX's core code-implementation brain. "
                "Generate production-grade code, no commentary."
            ),
            max_tokens=4096,
            temperature=0.7,
        )
        code = (code or "").strip()

        # STAGE 3: Validation
        validation_result = await self.validator.validate(code, spec)

        return {
            "spec": spec,
            "code": code,
            "validation": validation_result,
            "agents_used": ["MiniMax 2.5", "Xiaomi MiMo v2.5-pro", "Gemini 3.8 Flash"],
        }
