"""
Shared safe parsing, attribute-extraction, and event-loop helpers for APEX.

Prevents unhandled AttributeError / KeyError / IndexError / JSONDecodeError /
RuntimeError crashes on malformed LLM outputs, None responses, or Python 3.13
loop lookups while keeping errors visible as structured values.
"""

from __future__ import annotations

import asyncio
import json
from typing import Any, Optional


def safe_text(obj: Any) -> str:
    """Safely extract stripped text from a Gemini/OpenAI response, message, or string."""
    if obj is None:
        return ""
    if isinstance(obj, str):
        return obj.strip()
    txt = getattr(obj, "text", None)
    if isinstance(txt, str):
        return txt.strip()
    msg = getattr(obj, "message", None)
    if msg is not None:
        content = getattr(msg, "content", None)
        if isinstance(content, str):
            return content.strip()
    content = getattr(obj, "content", None)
    if isinstance(content, str):
        return content.strip()
    return ""


def strip_json_fences(raw: str) -> str:
    """Remove leading/trailing markdown code fences around JSON payloads."""
    s = (raw or "").strip()
    if s.startswith("```"):
        lines = s.splitlines()
        if lines and lines[0].lstrip().startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        s = "\n".join(lines).strip()
    return s


def safe_json_loads(raw: Any, default: Any = None) -> Any:
    """Parse JSON safely (handling None, markdown fences, and embedded objects)."""
    if isinstance(raw, (dict, list)):
        return raw
    s = safe_text(raw) if not isinstance(raw, str) else raw.strip()
    if not s:
        return {} if default is None else default
    cleaned = strip_json_fences(s)
    try:
        return json.loads(cleaned)
    except Exception:
        # Fallback: extract outermost {...} or [...] slice if extra prose surrounds JSON
        for open_ch, close_ch in (("{", "}"), ("[", "]")):
            i, j = cleaned.find(open_ch), cleaned.rfind(close_ch)
            if 0 <= i < j:
                try:
                    return json.loads(cleaned[i : j + 1])
                except Exception:
                    pass
    return {} if default is None else default


def safe_choice_content(resp: Any, default: str = "") -> str:
    """Safely read `resp.choices[0].message.content` without IndexError/AttributeError."""
    if resp is None:
        return default
    choices = getattr(resp, "choices", None)
    if not choices or len(choices) == 0:
        return default
    first = choices[0]
    msg = getattr(first, "message", None)
    if msg is None:
        return default
    content = getattr(msg, "content", None)
    return content if isinstance(content, str) else default


def safe_running_loop() -> asyncio.AbstractEventLoop:
    """Return the active running event loop (Python 3.13-safe) with fallback."""
    try:
        return asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.get_event_loop()
