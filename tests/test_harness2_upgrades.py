"""
Tests for harness2-inspired upgrades to APEX:
  - Hardened atomic CRUD, path containment, secret blocking, delete rollback
  - Observation disk-spill in AgentHarness
  - HookManager secret scrubbing, nested schema, PreToolUse/PostToolUse blocking
  - HarnessOptimizer Propose-Probe-Compose, blind selection, causal reflection
  - SkillManager causal verdict gating
"""

import json
import os
import shutil
import sys
import tempfile
from pathlib import Path
from unittest.mock import MagicMock

import pytest

from src.core.harness import AgentHarness
from src.core.hooks import HookManager
from src.core.models import ExecutionPlan, Skill, TaskStep
from src.routers.router import ParallelExecutor
from src.services.harness_optimizer import (
    CausalExperienceLibrary,
    HarnessOptimizer,
    ProbeOutcome,
    autotrigger_skills,
    validate_harness_tree,
)
from src.services.learning import SkillManager
from src.services.self_evolution import SelfEvolver
from src.tools.filesystem import FilesystemAgent
from src.tools.safety import SafetyGuard


@pytest.fixture
def temp_ws():
    d = tempfile.mkdtemp(prefix="apex_h2_test_")
    yield d
    shutil.rmtree(d, ignore_errors=True)


@pytest.mark.asyncio
async def test_filesystem_containment_and_blocked_secrets(temp_ws):
    fs = FilesystemAgent(safety=SafetyGuard(mode="auto-approve"), project_root=temp_ws)

    # Normal write inside workspace succeeds atomically
    target = os.path.join(temp_ws, "app.py")
    r_ok = await fs.write_file(target, "print('ok')\n")
    assert r_ok["success"] is True

    # Escape outside workspace fails
    outside = os.path.abspath(os.path.join(temp_ws, "..", "escaped.txt"))
    r_esc = await fs.write_file(outside, "bad")
    assert r_esc["success"] is False
    assert "escapes workspace root" in r_esc["error"]

    # Blocked secret paths/extensions fail
    r_env = await fs.write_file(os.path.join(temp_ws, ".env"), "SECRET=1")
    assert r_env["success"] is False
    assert "security policy" in r_env["error"]

    r_pem = await fs.create_file(os.path.join(temp_ws, "cert.pem"), "KEY")
    assert r_pem["success"] is False
    assert "security policy" in r_pem["error"]


@pytest.mark.asyncio
async def test_harness_delete_snapshot_and_rollback(temp_ws):
    h = AgentHarness(project_root=temp_ws)
    target = os.path.join(temp_ws, "important.py")
    with open(target, "w", encoding="utf-8") as f:
        f.write("VALUE = 42\n")

    res = await h._dispatch("delete", {"path": "important.py"})
    assert res["success"] is True
    assert not os.path.exists(target)

    rb = h.rollback()
    assert rb["success"] is True
    assert os.path.exists(target)
    with open(target, "r", encoding="utf-8") as f:
        assert f.read() == "VALUE = 42\n"


@pytest.mark.asyncio
async def test_harness_observation_spill_to_disk(temp_ws):
    h = AgentHarness(project_root=temp_ws)
    big_text = "LINE\n" * 3000  # > 6000 chars
    spilled_msg = h._spill_or_truncate(1, "view", big_text, max_chars=6000)

    assert "FULL output" in spilled_msg
    assert "obs_step_01_view.txt" in spilled_msg
    spill_file = os.path.join(h.run_context_dir, "obs_step_01_view.txt")
    assert os.path.isfile(spill_file)
    with open(spill_file, "r", encoding="utf-8") as f:
        assert f.read() == big_text


@pytest.mark.asyncio
async def test_hooks_scrub_env_and_block_pre_post_tool(temp_ws, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "super-secret-value-xyz")
    apex_dir = Path(temp_ws) / ".apex"
    apex_dir.mkdir(parents=True, exist_ok=True)

    py = json.dumps(sys.executable)
    # Hook script:
    # - PreToolUse on "bash": blocks dangerous command via JSON decision
    # - PostToolUse on "write": inspects stdin, checks GEMINI_API_KEY is scrubbed, blocks BAD_MARKER
    pre_script = (
        f'{py} -c "import sys,json; d=json.loads(sys.stdin.read()); '
        'print(json.dumps({\'decision\':\'block\',\'reason\':\'no rm\'}) if \'rm -rf\' in str(d) else \'{}\')"'
    )
    post_script = (
        f'{py} -c "import os,sys,json; d=json.loads(sys.stdin.read()); '
        'assert \'GEMINI_API_KEY\' not in os.environ; '
        'print(json.dumps({\'decision\':\'block\',\'reason\':\'BAD_MARKER detected\'})) '
        'if \'BAD_MARKER\' in str(d) else print(\'{}\')"'
    )
    hooks_cfg = {
        "hooks": {
            "PreToolUse": [{"matcher": "bash", "hooks": [{"type": "command", "command": pre_script}]}],
            "PostToolUse": [{"matcher": "write", "hooks": [{"type": "command", "command": post_script}]}],
        }
    }
    (apex_dir / "hooks.json").write_text(json.dumps(hooks_cfg), encoding="utf-8")

    hm = HookManager(project_root=temp_ws)
    h = AgentHarness(project_root=temp_ws, hooks=hm)

    # PreToolUse blocks bash with rm -rf
    r_pre = await h._dispatch("bash", {"command": "rm -rf /tmp/something"})
    assert r_pre["success"] is False
    assert "Blocked by PreToolUse hook" in r_pre["error"]

    # PostToolUse catches BAD_MARKER and confirms GEMINI_API_KEY was scrubbed
    r_post = await h._dispatch("write", {"path": "out.txt", "content": "contains BAD_MARKER"})
    assert r_post["success"] is False
    assert r_post.get("hook_blocked") is True
    assert "BAD_MARKER detected" in r_post["error"]

    # Clean write passes PostToolUse
    r_clean = await h._dispatch("write", {"path": "clean.txt", "content": "all good"})
    assert r_clean["success"] is True


@pytest.mark.asyncio
async def test_parallel_executor_pretool_hook_blocks(temp_ws):
    apex_dir = Path(temp_ws) / ".apex"
    apex_dir.mkdir(parents=True, exist_ok=True)
    py = json.dumps(sys.executable)
    cmd = f'{py} -c "import json; print(json.dumps({{\'decision\':\'block\',\'reason\':\'dag policy block\'}}))"'
    (apex_dir / "hooks.json").write_text(
        json.dumps({"PreToolUse": [{"matcher": "filesystem", "command": cmd}]}),
        encoding="utf-8",
    )
    hm = HookManager(project_root=temp_ws)
    ex = ParallelExecutor(hooks=hm)
    res = await ex.execute_step({"id": 1, "tool": "filesystem", "action": "write", "input_data": "{}"})
    assert res["success"] is False
    assert "dag policy block" in res["error"]


def test_harness_tree_validation_and_autotrigger():
    tree = {
        "systemprompt.md": "Always verify outputs.",
        "skills/csv_check/SKILL.md": "---\nname: csv_check\ndescription: Validate CSV totals\n---\nCheck sums.",
    }
    # Missing trigger before autotrigger
    with pytest.raises(ValueError, match="dead weight"):
        validate_harness_tree(tree)

    fixed = autotrigger_skills(tree)
    assert fixed == ["csv_check"]
    assert "csv_check" in tree["guardrails.md"]
    stats = validate_harness_tree(tree)
    assert stats["skills"] == 1

    # Path escape rejected
    bad_path = dict(tree, **{"../secret.txt": "nope"})
    with pytest.raises(ValueError, match="outside the editable harness surface"):
        validate_harness_tree(bad_path)

    # Grader verdict leak rejected
    leak_tree = dict(tree, **{"guardrails.md": tree["guardrails.md"] + '\n"test_pass_rate": 1.0'})
    with pytest.raises(ValueError, match="forbidden verdict marker"):
        validate_harness_tree(leak_tree)


def test_propose_probe_compose_and_causal_library(temp_ws):
    lib_root = os.path.join(temp_ws, "exp_lib")
    evolver = SelfEvolver.__new__(SelfEvolver)

    base_tree = {
        "systemprompt.md": "Process ledger.",
        "scripts/calc.py": "def total(xs):\n    return sum(x for x in xs if x > 0)\n",
    }

    def propose_fn(dim, ctx_dir, cur_tree, prev_err):
        assert (ctx_dir / "task.md").is_file()
        assert (ctx_dir / "rollouts" / "base.md").is_file()
        t = dict(cur_tree)
        if dim == "INV":
            t["scripts/calc.py"] = "def total(xs):\n    return sum(xs)\n"
            return t, "fix signed sum in scripts/calc.py"
        t["skills/ledger_rules/SKILL.md"] = (
            "---\nname: ledger_rules\ndescription: Handle debits and credits\n---\nKeep signs.\n"
        )
        return t, "add ledger_rules skill"

    def probe_fn(label, tree):
        ns = {}
        exec(tree["scripts/calc.py"], ns)
        val = ns["total"]([100, -25, 5])
        ok = val == 80
        return ProbeOutcome(
            label=label,
            tree=tree,
            ok=True,
            delivered=True,
            deliverable_text=f"Total: {val}" + (" (verified)" if ok else " (positive-only)"),
            trajectory=f"[ACTION] calc -> {val}",
        )

    def compose_fn(ctx_dir, cur_tree, pool):
        assert (ctx_dir / "pool" / "inv1" / "harness.diff").is_file()
        assert (ctx_dir / "pool" / "dom1" / "harness.diff").is_file()
        merged = dict(cur_tree)
        for cand in pool:
            merged.update(cand.tree)
        return merged, "merged inv1 script fix and dom1 skill"

    def select_fn(task_prompt, anon_artifacts):
        # Selector sees only A/B, never base1/agg1
        assert set(anon_artifacts).issubset({"A", "B"})
        chosen = next(k for k, v in anon_artifacts.items() if "Total: 80" in v)
        return chosen, "Matches signed total 80."

    def reflect_fn(ctx_dir, selection, outcomes):
        edits = [{
            "component": "scripts/calc.py",
            "change": "dropped positive-only filter",
            "observed": "base returned 105, agg1 returned 80",
            "verdict": "helped",
        }]
        exp = {
            "cue": "When a ledger contains signed credits and debits",
            "lesson": "Sum all signed entries in scripts/calc.py without filtering > 0.",
            "evidence": "scripts/calc.py contrast: base=105 vs agg1=80",
            "confidence": "high",
        }
        return edits, exp

    res = evolver.run_recursive_evolution(
        task_id="ledger-01",
        domain="accounting",
        task_prompt="Sum signed entries [100, -25, 5].",
        steps_log=[{"step": 1, "tool": "python_run", "args": {}, "result": {"success": True, "output": "Total: 105"}}],
        base_tree=base_tree,
        probe_fn=probe_fn,
        propose_fn=propose_fn,
        compose_fn=compose_fn,
        select_fn=select_fn,
        reflect_fn=reflect_fn,
        library_root=lib_root,
    )

    assert res["chosen_label"] == "agg1"
    assert res["library_entry"] is not None
    assert Path(lib_root, "accounting", "INDEX.md").is_file()
    assert "ledger_rules" in res["chosen_tree"]["guardrails.md"]

    # Anti-confounding guard: confounded-only edits must NOT be stored
    lib = CausalExperienceLibrary(root=lib_root)
    res_confounded = lib.add(
        domain="accounting",
        task_id="ledger-02",
        harness_tree=base_tree,
        why="unclear",
        edits=[{"component": "systemprompt.md", "change": "rewrote", "observed": "unclear", "verdict": "confounded"}],
        experience={"cue": "x", "lesson": "y", "evidence": "z"},
    )
    assert res_confounded is None


def test_skill_manager_causal_verdict_gating():
    mgr = SkillManager.__new__(SkillManager)
    mgr.collection = MagicMock()

    skill = Skill(
        name="s1",
        description="desc",
        query_pattern="pat",
        plan_template=ExecutionPlan(
            task_plan=[TaskStep(id=1, action="a", description="d")],
            tools_required=[],
            requires_clarification=False,
            summary="sum",
        ),
        usage_count=4,
        tier="Common",
    )

    # Hurt / confounded must NOT promote to Extra even though usage_count is 4
    assert mgr.reinforce_skill(skill, verdict="confounded", evidence="multiple edits") is None
    assert skill.tier == "Common"
    assert skill.usage_count == 4

    assert mgr.reinforce_skill(skill, verdict="hurt", evidence="broke build") is None
    assert skill.tier == "Common"

    # Helped promotes Common -> Extra
    promo = mgr.reinforce_skill(skill, verdict="helped", evidence="fixed test")
    assert promo is not None
    assert skill.tier == "Extra"
    assert skill.usage_count == 5


@pytest.mark.asyncio
async def test_nested_live_displays_do_not_crash():
    from io import StringIO
    from rich.console import Console
    from src.core.animations import Agent3DLoader, status_ticker, thinking_cascade

    c = Console(file=StringIO(), force_terminal=True)

    async def work():
        return "done"

    async with status_ticker(c):
        res = await thinking_cascade(work(), ["Phase 1"], console=c)
        assert res == "done"
        async with Agent3DLoader("Coder", console=c) as loader:
            await loader.set_action("step 1")


@pytest.mark.asyncio
async def test_workspace_descriptive_action_and_execution_plan_task_plan():
    plan = ExecutionPlan(
        task_plan=[TaskStep(id=1, action="Perform a deep scan", description="Scan workspace", tool="workspace")],
        tools_required=["workspace"],
        requires_clarification=False,
        summary="Deep scan workspace",
    )
    # Verify TaskStep / task_plan extraction matches main.py logic
    tasks_str = ", ".join(
        f"{(t.get('tool') if isinstance(t, dict) else getattr(t, 'tool', None)) or 'think'}:"
        f"{(t.get('action') if isinstance(t, dict) else getattr(t, 'action', None)) or ''}"
        for t in plan.task_plan
    )
    assert "workspace:Perform a deep scan" in tasks_str

    ex = ParallelExecutor()
    mock_ws = MagicMock()
    mock_active = MagicMock()
    mock_active.name = "mummywebsite"
    mock_ws.get_active.return_value = mock_active
    mock_ws.scan_local_files.return_value = ["index.html", "package.json"]
    mock_ws.get_project_context_summary.return_value = "PROJECT: mummywebsite\nFILES: index.html, package.json"
    ex.workspace = mock_ws

    res = await ex.execute_step({
        "id": 1,
        "tool": "workspace",
        "action": "Perform a deep scan of the current workspace",
        "input_data": "",
    })
    assert res["success"] is True
    assert "mummywebsite" in res["output"]


