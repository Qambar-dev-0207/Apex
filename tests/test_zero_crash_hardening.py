import asyncio
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from rich.console import Console
from rich.live import Live
from rich.text import Text

from src.core.animations import safe_live, StatusTicker
from src.core.harness import AgentHarness
from src.core.models import ExecutionPlan, TaskStep
from src.core.safe_utils import (
    safe_choice_content,
    safe_json_loads,
    safe_running_loop,
    safe_text,
    strip_json_fences,
)
from src.routers.router import ParallelExecutor
from src.tools.shell import ShellAgent


def test_safe_live_prevents_nested_live_error():
    """Nested Rich Live displays must degrade to no-op instead of throwing LiveError."""
    console = Console(force_terminal=True)
    with Live(Text("outer"), console=console, transient=True):
        # Calling Live(...) directly here would raise LiveError ("Only one live display may be active at once")
        with safe_live(Text("inner"), console=console, transient=True) as inner_live:
            inner_live.update(Text("still safe"))


async def test_status_ticker_nested_inside_live_does_not_crash():
    console = Console(force_terminal=True)
    with Live(Text("outer"), console=console, transient=True):
        async with StatusTicker(console) as ticker:
            await ticker.set("Sub-task")
            # Degrades cleanly when another Live display is already active
            assert ticker._live is None


def test_safe_text_and_json_helpers():
    assert safe_text(None) == ""
    assert safe_text(SimpleNamespace(text=None)) == ""
    assert safe_text(SimpleNamespace(text="  hello  ")) == "hello"
    assert safe_text(SimpleNamespace(message=SimpleNamespace(content="  world "))) == "world"

    fenced = "```json\n{\"a\": 1}\n```"
    assert strip_json_fences(fenced) == '{"a": 1}'
    assert safe_json_loads(fenced) == {"a": 1}
    assert safe_json_loads("not json", default={"fallback": True}) == {"fallback": True}
    assert safe_json_loads(None, default=[]) == []

    assert safe_choice_content(None) == ""
    assert safe_choice_content(SimpleNamespace(choices=[])) == ""
    resp = SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=" ok "))])
    assert safe_choice_content(resp) == " ok "


async def test_safe_running_loop():
    loop = safe_running_loop()
    assert isinstance(loop, asyncio.AbstractEventLoop)


async def test_shell_execute_handles_none_and_empty():
    shell = ShellAgent()
    res_none = await shell.execute(None)
    assert res_none["success"] is False
    assert "error" in res_none

    res_empty = await shell.execute("   ")
    assert res_empty["success"] is False
    assert "error" in res_empty


async def test_parallel_executor_awaits_vision_ocr_and_handles_none_inputs():
    executor = ParallelExecutor.__new__(ParallelExecutor)
    executor.concurrency_limit = asyncio.Semaphore(2)
    executor.console = None
    executor.hooks = None
    executor.telemetry = MagicMock()
    executor.primary = None
    executor.mcp = AsyncMock()
    executor.mcp.call_tool = AsyncMock(return_value={"success": True, "output": "ok"})
    executor.retina = MagicMock()
    executor.retina.ocr_image = AsyncMock(return_value="extracted ocr text")
    executor.git = MagicMock()
    executor.git.checkout = MagicMock(return_value={"success": True, "output": "checked out"})
    executor.diff = MagicMock()
    executor.diff.run = MagicMock(return_value={"success": True, "output": "no diff"})

    # 1. vision:ocr must await async ocr_image (never return raw coroutine repr)
    res_ocr = await executor.execute_step({
        "id": 1,
        "tool": "vision",
        "action": "ocr",
        "input_data": "shot.png",
    })
    assert res_ocr["success"] is True
    assert res_ocr["output"] == "extracted ocr text"
    executor.retina.ocr_image.assert_awaited_once()

    # 2. mcp with missing 'args' defaults to {}
    res_mcp = await executor.execute_step({
        "id": 2,
        "tool": "mcp",
        "action": "call",
        "input_data": json.dumps({"server": "srv", "tool": "ping"}),
    })
    assert res_mcp["success"] is True
    executor.mcp.call_tool.assert_awaited_once_with("srv", "ping", {})

    # 3. None input_data does not raise AttributeError on git/diff/shell
    res_diff = await executor.execute_step({
        "id": 3,
        "tool": "diff",
        "action": "DIFF",
        "input_data": None,
    })
    assert res_diff["success"] is True

    executor.shell = ShellAgent()
    res_shell = await executor.execute_step({
        "id": 4,
        "tool": "shell",
        "action": "run",
        "input_data": None,
    })
    assert res_shell["success"] is False


async def test_agent_harness_missing_args_and_empty_choices(tmp_path):
    mock_client = MagicMock()
    mock_client.chat.completions.create.return_value = SimpleNamespace(choices=[])
    harness = AgentHarness(project_root=str(tmp_path))
    harness._select_brain = MagicMock(return_value=(mock_client, "mock-model"))

    res_run = await harness.run("test goal")
    assert res_run["success"] is False
    assert "empty choices" in res_run["error"]

    # Missing required args return structured error instead of KeyError
    res_view = await harness._dispatch("view", {})
    assert res_view["success"] is False
    res_write = await harness._dispatch("write", {"path": "x.txt"})
    assert res_write["success"] is False
    res_edit = await harness._dispatch("edit", {"path": "x.txt"})
    assert res_edit["success"] is False


async def test_main_local_path_slash_containment_and_blindspot(monkeypatch):
    import main as apex_main

    # 1. local_path handled cleanly in process_user_turn via OllamaClient
    engine = MagicMock()
    engine.console = Console(force_terminal=False)
    engine.pending_clarification = None
    engine.auto_swarm_enabled = False
    engine.economy_mode = False
    engine.voice_enabled = False
    engine.voice = None
    engine.active_project_name = None
    engine.session_id = "test-sess"
    engine.hooks = AsyncMock()
    engine.hooks.fire = AsyncMock()
    engine.think_partner = None
    engine.self_evolver = None
    engine.knowledge_forge = None
    engine.code_compass = None
    engine.retina = None
    engine.workspace = MagicMock()
    engine.workspace.get_active.return_value = None
    engine.workspace.get_directives.return_value = ""
    engine.parallel_executor = MagicMock()
    engine.parallel_executor.hw.get_vitals.return_value = SimpleNamespace(
        cpu_percent=10.0, ram_percent=20.0, status="nominal"
    )
    engine.predictor = None
    engine.memory_manager = MagicMock()
    engine.memory_manager.get_relevant_context = AsyncMock(return_value="")
    engine.memory_manager.store_interaction = AsyncMock()
    engine.cognitive_core = MagicMock()
    engine.cognitive_core.analyze_input.return_value = SimpleNamespace(flow_active=False)
    engine.cognitive_core.synthesize_apex_state.return_value = SimpleNamespace(
        mood="calm", tone_instruction=""
    )
    engine.knowledge_visualizer = MagicMock()
    engine.knowledge_visualizer.get_pruned_context = AsyncMock(return_value="")
    engine.classifier = MagicMock()
    engine.classifier.reflex = MagicMock()
    engine.classifier.reflex.decide = AsyncMock(
        return_value=SimpleNamespace(
            intent="chat",
            confidence=0.1,
            needs_llm=True,
            prefetch_hint=[],
            to_classification=lambda: {"intent": "chat", "complexity": "low"},
        )
    )
    engine.classifier.classify = AsyncMock(
        return_value={"intent": "chat", "complexity": "low", "requires_vision": False}
    )
    engine.auto_selector = MagicMock()
    engine.auto_selector.pick_best = AsyncMock(return_value=None)
    engine.router = MagicMock()
    engine.router.route = MagicMock(return_value="local_path")
    engine.ollama_client = MagicMock()
    engine.ollama_client.llm_model = "qwen2.5-coder"
    engine.ollama_client.get_completion = MagicMock(return_value="Local sovereign answer")
    engine.assembler = MagicMock()
    engine.skills_dir = "."

    handled = await apex_main.APEXEngine.handle_user_turn(engine, "explain python generators")
    assert handled is True
    engine.ollama_client.get_completion.assert_called_once()
    engine.assembler.render_final_response.assert_called_once()

    # 2. handle_slash containment catches internal exceptions gracefully
    broken_engine = MagicMock()
    broken_engine.console = Console(force_terminal=False)
    broken_engine.knowledge_visualizer.generate_svg.side_effect = RuntimeError("boom")
    res_slash = await apex_main.handle_slash(broken_engine, "/map", ".")
    assert res_slash is True

    # 3. /blindspot handles string items in action list without AttributeError
    bs_engine = MagicMock()
    bs_engine.console = Console(force_terminal=False)
    bs_engine.genius = MagicMock()
    bs_engine.genius.blindspots_only = AsyncMock(return_value={
        "blind_spots": ["missing tests"],
        "action": ["write unit tests", {"rank": 2, "step": "run pytest", "rationale": "verify"}],
        "one_liner": "Ship carefully.",
    })
    res_bs = await apex_main.handle_slash(bs_engine, "/blindspot check release", ".")
    assert res_bs is True


async def test_main_none_plan_summary_handled(monkeypatch):
    import main as apex_main

    monkeypatch.setattr(apex_main.Prompt, "ask", lambda *a, **k: "ok")
    engine = MagicMock()
    engine.console = Console(force_terminal=False)
    engine.pending_clarification = None
    engine.auto_swarm_enabled = False
    engine.economy_mode = False
    engine.voice_enabled = False
    engine.voice = None
    engine.active_project_name = None
    engine.session_id = "test-sess"
    engine.hooks = AsyncMock()
    engine.hooks.fire = AsyncMock()
    engine.think_partner = None
    engine.self_evolver = None
    engine.knowledge_forge = None
    engine.code_compass = None
    engine.retina = None
    engine.workspace = MagicMock()
    engine.workspace.get_active.return_value = None
    engine.workspace.get_directives.return_value = ""
    engine.parallel_executor = MagicMock()
    engine.parallel_executor.hw.get_vitals.return_value = SimpleNamespace(
        cpu_percent=10.0, ram_percent=20.0, status="nominal"
    )
    engine.parallel_executor.safety_guard.mode = "auto-approve"
    engine.parallel_executor.run = AsyncMock(return_value={
        "results": {1: {"success": True, "output": "ok"}},
        "summary": None,
    })
    engine.harness = MagicMock()
    engine.harness.mimo = None
    engine.harness.run = AsyncMock(return_value={"success": True, "summary": None})
    engine.predictor = None
    engine.memory_manager = MagicMock()
    engine.memory_manager.get_relevant_context = AsyncMock(return_value="")
    engine.memory_manager.store_interaction = AsyncMock()
    engine.cognitive_core = MagicMock()
    engine.cognitive_core.analyze_input.return_value = SimpleNamespace(flow_active=False)
    engine.cognitive_core.synthesize_apex_state.return_value = SimpleNamespace(
        mood="calm", tone_instruction=""
    )
    engine.cognitive_core.get_system_personality_prompt.return_value = ""
    engine.classifier = MagicMock()
    engine.classifier.reflex = MagicMock()
    engine.classifier.reflex.decide = AsyncMock(
        return_value=SimpleNamespace(
            intent="coding",
            confidence=0.1,
            needs_llm=True,
            prefetch_hint=[],
            to_classification=lambda: {"intent": "coding", "complexity": "low"},
        )
    )
    engine.classifier.classify = AsyncMock(
        return_value={"intent": "coding", "complexity": "low", "requires_vision": False}
    )
    engine.auto_selector = MagicMock()
    engine.auto_selector.pick_best = AsyncMock(return_value=None)
    engine.router = MagicMock()
    engine.router.route = MagicMock(return_value="thinking_path")
    engine.gemini_client = MagicMock()
    engine.gemini_client.generate_plan = AsyncMock(return_value=ExecutionPlan(
        task_plan=[TaskStep(id=1, action="list", description="list files", tool="filesystem", input_data=".")],
        tools_required=["filesystem"],
        requires_clarification=False,
        summary="List workspace",
    ))
    engine.learning_manager = MagicMock()
    engine.learning_manager.skill_manager.find_matching_skill.return_value = None
    engine.learning_manager.record_execution = MagicMock()
    engine.assembler = MagicMock()
    engine.assembler.render_plan.return_value = "Plan preview"
    engine.knowledge_visualizer = MagicMock()
    engine.knowledge_visualizer.get_pruned_context = AsyncMock(return_value="")
    engine.knowledge_visualizer.update_from_interaction = AsyncMock()
    engine.skills_dir = "."

    handled = await apex_main.APEXEngine.handle_user_turn(engine, "implement helper")
    assert handled is True
    engine.harness.run.assert_awaited_once()
    engine.memory_manager.store_interaction.assert_awaited_once()
    stored_response = engine.memory_manager.store_interaction.call_args[0][2]
    assert isinstance(stored_response, str) and len(stored_response) > 0
