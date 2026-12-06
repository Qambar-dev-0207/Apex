import os
import tempfile
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from rich.console import Console

from src.core.harness import AgentHarness, CREATIVE_DESIGN_DIRECTIVE, _is_ui_or_design_goal
from src.core.skills_library import get_god_mode_skills
from src.models.mimo_path import MimoClient


def test_mimo_client_uses_open_source_coding_model_and_matches_groq_key(monkeypatch):
    monkeypatch.delenv("USE_NVIDIA_MIMO", raising=False)
    monkeypatch.delenv("USE_XIAOMI_MIMO", raising=False)
    monkeypatch.delenv("APEX_CODING_MODEL", raising=False)
    monkeypatch.setenv("GROQ_API_KEY", "gsk_test_groq_key_1234567890")
    monkeypatch.setenv("MIMO_API_KEY", "sk-sgi_wrong_for_groq")

    client = MimoClient()
    assert client.model == "qwen/qwen3.8-27b"
    assert client.base_url == "https://api.groq.com/openai/v1"
    # Must pair Groq URL with GROQ_API_KEY, never MIMO_API_KEY
    assert client.api_key == "gsk_test_groq_key_1234567890"
    assert client.is_online is True


def test_unslop_skill_registered_in_library_and_markdown():
    skills = get_god_mode_skills()
    names = [s.name for s in skills]
    assert any("unslop" in n.lower() for n in names)

    md_path = os.path.join(
        os.path.dirname(os.path.dirname(__file__)),
        "src", "core", "skills", "unslop", "SKILL.md"
    )
    assert os.path.exists(md_path)
    txt = open(md_path, "r", encoding="utf-8").read()
    assert "name: unslop" in txt
    assert "CC-BY-4.0" in txt


def test_ui_design_goal_detection_and_creative_injection():
    assert _is_ui_or_design_goal("Build a 3D building website with cinematic scroll") is True
    assert _is_ui_or_design_goal("Refactor sqlite cursor leak in memory.py") is False
    assert "ZERO AI SLOP" in CREATIVE_DESIGN_DIRECTIVE


async def test_harness_injects_unslop_and_fails_over_on_401():
    tmp = tempfile.mkdtemp()
    bad_client = MagicMock()
    bad_client.chat.completions.create.side_effect = RuntimeError("Error code: 401 - invalid_api_key")

    good_msg = SimpleNamespace(content="Built cinematic R3F page", tool_calls=[])
    good_resp = SimpleNamespace(choices=[SimpleNamespace(message=good_msg)])
    good_client = MagicMock()
    good_client.chat.completions.create.return_value = good_resp

    mock_mimo = SimpleNamespace(client=bad_client, model="bad-coder", is_online=True)
    mock_groq = SimpleNamespace(client=good_client, model="qwen/qwen3.8-27b")
    h = AgentHarness(project_root=tmp, mimo=mock_mimo, groq=mock_groq)

    res = await h.run("build a cinematic 3D building website when scrolled")
    assert res["success"] is True
    assert "Built cinematic R3F page" in res["summary"]
    # Confirm Unslop / creative designer directive was injected into system prompt
    sent_messages = good_client.chat.completions.create.call_args.kwargs["messages"]
    assert sent_messages[0]["role"] == "system"
    assert "UNSLOP AI" in sent_messages[0]["content"]


async def test_main_ambiguous_build_wish_asks_help_or_build_concisely(monkeypatch):
    import main as apex_main

    engine = MagicMock()
    engine.console = Console(force_terminal=False)
    engine.pending_clarification = None
    engine.auto_swarm_enabled = False
    engine.economy_mode = False
    engine.voice_enabled = False
    engine.voice = None
    engine.active_project_name = None
    engine.session_id = "sess-1"
    engine.hooks = AsyncMock()
    engine.hooks.fire = AsyncMock()
    engine.self_evolver = None
    engine.knowledge_forge = None
    engine.think_partner = None
    engine.auto_selector = MagicMock()
    engine.auto_selector.pick_best = AsyncMock(return_value=None)
    engine.classifier = MagicMock()
    engine.classifier.reflex = MagicMock()
    engine.classifier.reflex.decide = AsyncMock()
    engine.gemini_client = MagicMock()
    engine.skills_dir = "."

    handled = await apex_main.APEXEngine.handle_user_turn(
        engine, "i want there to be a 3d building that gets closer and cinematic when scrolled"
    )
    assert handled is True
    # Saved original wish for seamless follow-up without wasting LLM tokens
    assert engine.pending_clarification == {
        "original_prompt": "i want there to be a 3d building that gets closer and cinematic when scrolled"
    }
    engine.classifier.classify.assert_not_called()
    engine.gemini_client.generate_plan.assert_not_called()
