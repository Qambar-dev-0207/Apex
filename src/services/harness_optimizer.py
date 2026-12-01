"""
Recursive Harness Optimizer for APEX — adapted from google-research/harness2.

Implements:
  1. Editable 8-component harness surface (`c1..c8`) with validation, auto-triggering,
     always-on token caps, Python compile checks, and hook schema verification.
  2. Zero-truncation on-disk evidence context (`context/task.md`, `rollouts/`,
     `harness/`, `pool/<label>/harness.diff`, `library/`).
  3. Task-level Propose (INV machinery + DOM domain) -> Probe -> Compose recursion.
  4. Blind anonymized deliverable selection (`A`, `B`, ...) without provenance.
  5. Causal experience reflection (`helped | hurt | no_observed_effect | confounded`)
     and per-domain `CausalExperienceLibrary` (`INDEX.md` + `EXPERIENCE.md`).
"""

from __future__ import annotations

import difflib
import hashlib
import json
import os
import random
import re
import shutil
import tempfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Dict, List, Mapping, Optional, Sequence, Tuple

from src.tools.filesystem import atomic_write_text


Tree = Dict[str, str]

ALWAYS_ON_FILES = (
    "systemprompt.md",
    "guardrails.md",
    "LongTermMEMORY.md",
    "tool_guidance.md",
)
ALWAYS_ON_MAX_CHARS = 24_000
HOOKS_FILE = ".apex/hooks.json"
HOOK_EVENTS = frozenset({
    "SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse", "Stop",
})
VALID_VERDICTS = frozenset({"helped", "hurt", "no_observed_effect", "confounded"})

_NAME_RX = r"[a-z0-9][a-z0-9_\-]*"
_SKILL_RX = re.compile(rf"skills/({_NAME_RX})/SKILL\.md")
_SKILL_SCRIPT_RX = re.compile(rf"skills/{_NAME_RX}/scripts/[A-Za-z0-9_.\-]+")
_SUBAGENT_RX = re.compile(rf"sub_agents/({_NAME_RX})/AGENT\.md")
_SCRIPT_RX = re.compile(r"scripts/[a-z0-9_][a-z0-9_]*\.py")
_SCRIPT_REF_RX = re.compile(r"(?:python3?\s+)((?:skills/[\w\-]+/)?scripts/[\w.\-]+\.py)")

GRADER_VERDICT_MARKERS = (
    "deterministic_eval_summary",
    "deterministic_eval_result",
    '"passed_count"',
    '"pass_rate"',
    '"test_pass_rate"',
)


def normalize_rel(rel: str) -> str:
    """Normalize a relative harness path and reject directory-escape attempts."""
    r = str(rel).strip().replace("\\", "/")
    if r.startswith("/") or ".." in r.split("/"):
        raise ValueError(f"path escapes harness root: {rel!r}")
    while r.startswith("./"):
        r = r[2:]
    return r.strip("/")


def is_allowed_harness_path(rel: str) -> bool:
    """True iff `rel` belongs to APEX's editable c1..c8 harness surface."""
    try:
        norm = normalize_rel(rel)
    except ValueError:
        return False
    if norm in ALWAYS_ON_FILES or norm == HOOKS_FILE:
        return True
    return bool(
        _SKILL_RX.fullmatch(norm)
        or _SKILL_SCRIPT_RX.fullmatch(norm)
        or _SUBAGENT_RX.fullmatch(norm)
        or _SCRIPT_RX.fullmatch(norm)
    )


def always_on_text(tree: Mapping[str, str]) -> str:
    return "\n\n".join(tree.get(f, "") for f in ALWAYS_ON_FILES if tree.get(f))


def skill_names(tree: Mapping[str, str]) -> List[str]:
    return sorted({m.group(1) for rel in tree if (m := _SKILL_RX.fullmatch(rel))})


def autotrigger_skills(tree: Tree, *, always_on_max: int = ALWAYS_ON_MAX_CHARS) -> List[str]:
    """Ensure every skill in `skills/<name>/SKILL.md` is named in always-on text."""
    body = always_on_text(tree)
    repaired: List[str] = []
    for name in skill_names(tree):
        if name in body:
            continue
        fm = tree.get(f"skills/{name}/SKILL.md", "")[:600]
        m = re.search(r"^description:\s*(.+)$", fm, re.M)
        desc = m.group(1).strip().rstrip(".") if m else f"the {name} workflow applies"
        line = f"- When {desc}, load the `{name}` skill."
        cur = tree.get("guardrails.md", "")
        if len(always_on_text(tree)) + len(line) + 2 > always_on_max:
            continue
        tree["guardrails.md"] = (cur.rstrip() + "\n" + line + "\n") if cur.strip() else (line + "\n")
        body = always_on_text(tree)
        repaired.append(name)
    return repaired


def assert_no_grader_verdicts(tree: Mapping[str, str]) -> None:
    """Prevent grader/rubric verdict strings from entering stored harness trees."""
    for rel, content in tree.items():
        for marker in GRADER_VERDICT_MARKERS:
            if marker in rel or marker in str(content):
                raise ValueError(f"harness entry {rel!r} contains forbidden verdict marker {marker!r}")


def validate_harness_tree(
    tree: Mapping[str, str],
    *,
    always_on_max: int = ALWAYS_ON_MAX_CHARS,
) -> Dict[str, int]:
    """Validate c1..c8 invariants (paths, token cap, skill frontmatter/triggers, Python syntax, hooks)."""
    errs: List[str] = []
    for rel in tree:
        if not is_allowed_harness_path(rel):
            errs.append(f"path {rel!r} is outside the editable harness surface")

    body = always_on_text(tree)
    if len(body) > always_on_max:
        errs.append(f"always-on content is {len(body)} chars, exceeding {always_on_max} cap")

    skills = skill_names(tree)
    for name in skills:
        fm = tree[f"skills/{name}/SKILL.md"][:600]
        if not re.search(r"^description:\s*\S", fm, re.M):
            errs.append(f"skills/{name}/SKILL.md missing `description:` frontmatter")
        m_name = re.search(r"^name:\s*(\S+)\s*$", fm, re.M)
        if not (m_name and m_name.group(1) == name):
            errs.append(f"skills/{name}/SKILL.md needs frontmatter `name: {name}`")
        if name not in body:
            errs.append(f"skill {name!r} is never named in always-on text (dead weight)")

    for rel, src in tree.items():
        if _SCRIPT_RX.fullmatch(rel) or (_SKILL_SCRIPT_RX.fullmatch(rel) and rel.endswith(".py")):
            try:
                compile(src, rel, "exec")
            except (SyntaxError, ValueError) as exc:
                errs.append(f"{rel} does not compile: {exc}")

    if HOOKS_FILE in tree:
        try:
            doc = json.loads(tree[HOOKS_FILE])
            event_map = doc.get("hooks") if isinstance(doc, dict) and isinstance(doc.get("hooks"), dict) else doc
            if not isinstance(event_map, dict) or not event_map:
                errs.append(f"{HOOKS_FILE} must map hook events to entry lists")
            else:
                for ev, entries in event_map.items():
                    if ev not in HOOK_EVENTS:
                        errs.append(f"{HOOKS_FILE}: unknown event {ev!r}")
                    elif not isinstance(entries, list):
                        errs.append(f"{HOOKS_FILE}: {ev} must be a list")
        except json.JSONDecodeError as exc:
            errs.append(f"{HOOKS_FILE} invalid JSON: {exc}")

    have_scripts = {rel for rel in tree if _SCRIPT_RX.fullmatch(rel) or _SKILL_SCRIPT_RX.fullmatch(rel)}
    for rel, src in tree.items():
        if _SKILL_RX.fullmatch(rel) or rel in ALWAYS_ON_FILES:
            for ref in _SCRIPT_REF_RX.findall(src):
                if ref not in have_scripts:
                    errs.append(f"{rel} invokes `{ref}` which is not in the harness")

    assert_no_grader_verdicts(tree)
    if errs:
        raise ValueError(" | ".join(errs))

    return {
        "always_on_chars": len(body),
        "n_files": len(tree),
        "skills": len(skills),
        "scripts": sum(1 for r in tree if _SCRIPT_RX.fullmatch(r)),
    }


def diff_trees(before: Mapping[str, str], after: Mapping[str, str]) -> Dict[str, Any]:
    added = sorted(set(after) - set(before))
    removed = sorted(set(before) - set(after))
    modified = sorted(k for k in set(before) & set(after) if before[k] != after[k])
    unified = "".join(
        line
        for name in sorted(set(before) | set(after))
        for line in difflib.unified_diff(
            before.get(name, "").splitlines(keepends=True),
            after.get(name, "").splitlines(keepends=True),
            fromfile=f"base/{name}",
            tofile=f"candidate/{name}",
        )
    )
    return {
        "added": added,
        "removed": removed,
        "modified": modified,
        "changed": bool(added or removed or modified),
        "unified_diff": unified,
    }


def render_steps_trajectory(steps_log: Sequence[Mapping[str, Any]]) -> str:
    """Render AgentHarness.steps_log into harness2's [ACTION]/[OBSERVATION]/[ERROR] grammar."""
    if not steps_log:
        return "(no trajectory steps recorded)"
    lines: List[str] = []
    for entry in steps_log:
        step = entry.get("step", "?")
        tool = entry.get("tool", "unknown")
        args = json.dumps(entry.get("args") or {}, ensure_ascii=False)
        res = entry.get("result") or {}
        lines.append(f"[ACTION step={step}] {tool}({args})")
        if res.get("success"):
            lines.append(f"[OBSERVATION] {res.get('output', '')}")
        else:
            lines.append(f"[OBSERVATION ERROR] {res.get('error', 'unknown error')}")
    return "\n".join(lines)


def write_tree_to_disk(tree: Mapping[str, str], dest: Path) -> Path:
    dest.mkdir(parents=True, exist_ok=True)
    for rel, content in tree.items():
        norm = normalize_rel(rel)
        target = dest / norm
        atomic_write_text(str(target), content)
    return dest


def read_tree_from_disk(src: Path) -> Tree:
    out: Tree = {}
    if not src.is_dir():
        return out
    for p in sorted(src.rglob("*")):
        if not p.is_file() or "__pycache__" in p.parts:
            continue
        rel = p.relative_to(src).as_posix()
        if is_allowed_harness_path(rel):
            out[rel] = p.read_text(encoding="utf-8", errors="replace")
    return out


def assign_anonymous_ids(labels: Sequence[str], *, task_id: str, k: int = 1, mode: str = "agg") -> Dict[str, str]:
    """Deterministic seeded anonymization: {'A': label1, 'B': label2, ...}."""
    seed = int(hashlib.sha1(f"{task_id}|{k}|{mode}".encode()).hexdigest()[:12], 16)
    ordered = sorted(labels)
    random.Random(seed).shuffle(ordered)
    mapping: Dict[str, str] = {}
    for idx, lbl in enumerate(ordered):
        n = idx + 1
        anon = ""
        while n:
            n, rem = divmod(n - 1, 26)
            anon = chr(ord("A") + rem) + anon
        mapping[anon] = lbl
    return mapping


@dataclass
class ProbeOutcome:
    label: str
    tree: Tree
    ok: bool
    delivered: bool
    deliverable_text: str
    trajectory: str
    notes: str = ""
    error: str = ""


@dataclass
class SelectionResult:
    chosen_id: str
    chosen_label: str
    why: str
    id_map: Dict[str, str]
    fallback: bool = False


class CausalExperienceLibrary:
    """
    Per-domain causal experience store (`.apex/experience_library/<domain>/`),
    modeled on harness2's `core/library.py`.
    """

    def __init__(self, root: str | Path = ".apex/experience_library"):
        self.root = Path(root)

    @staticmethod
    def _domain_slug(domain: str) -> str:
        return re.sub(r"[^A-Za-z0-9_.-]+", "_", (domain or "general").strip()).strip("_") or "general"

    @staticmethod
    def _task_slug(task_id: str) -> str:
        return re.sub(r"[^A-Za-z0-9_.-]+", "_", task_id.replace("/", "__")).strip("_") or "task"

    def domain_dir(self, domain: str) -> Path:
        return self.root / self._domain_slug(domain)

    def list_entries(self, domain: str) -> List[str]:
        hdir = self.domain_dir(domain) / "harnesses"
        if not hdir.is_dir():
            return []
        return sorted(p.name for p in hdir.iterdir() if p.is_dir())

    def add(
        self,
        *,
        domain: str,
        task_id: str,
        harness_tree: Mapping[str, str],
        why: str,
        edits: Sequence[Mapping[str, str]],
        experience: Mapping[str, str],
    ) -> Optional[Path]:
        """Store an adopted harness and non-confounded transferable lesson."""
        if not all(str(experience.get(f, "")).strip() for f in ("cue", "lesson", "evidence")):
            return None
        # Anti-confounding guard: refuse to store a lesson supported only by confounded rows
        verdicts = {str(e.get("verdict", "")).strip().lower() for e in edits}
        if verdicts and verdicts == {"confounded"}:
            return None

        assert_no_grader_verdicts(harness_tree)
        entry_dir = self.domain_dir(domain) / "harnesses" / self._task_slug(task_id)
        shutil.rmtree(entry_dir / "harness", ignore_errors=True)
        write_tree_to_disk(harness_tree, entry_dir / "harness")

        lines = [
            f"# {task_id}",
            "",
            "## Why this was chosen",
            why.strip() or "(no selection note)",
            "",
            "## What each edit did",
        ]
        for row in edits:
            lines.append(
                f"- **{row.get('component', '?')}** (`{row.get('verdict', 'confounded')}`): "
                f"{row.get('change', '')} — observed: {row.get('observed', '')}"
            )
        lines += [
            "",
            "## Transferable lesson",
            f"- **cue**: {experience['cue'].strip()}",
            f"- **lesson**: {experience['lesson'].strip()}",
            f"- **evidence**: {experience['evidence'].strip()}",
            f"- **confidence**: {str(experience.get('confidence', 'medium')).strip()}",
            "",
        ]
        atomic_write_text(str(entry_dir / "EXPERIENCE.md"), "\n".join(lines))
        self.rebuild_index(domain)
        return entry_dir

    def rebuild_index(self, domain: str) -> Path:
        ddir = self.domain_dir(domain)
        ddir.mkdir(parents=True, exist_ok=True)
        rows = [
            f"# Experience Library — {domain}",
            "",
            "Adopted harnesses and evidence-backed lessons in this domain:",
            "",
        ]
        entries = self.list_entries(domain)
        if not entries:
            rows.append("_(empty)_")
        for name in entries:
            exp_path = ddir / "harnesses" / name / "EXPERIENCE.md"
            cue = ""
            if exp_path.is_file():
                for ln in exp_path.read_text(encoding="utf-8", errors="replace").splitlines():
                    if ln.startswith("- **cue**:"):
                        cue = ln.split(":", 1)[1].strip()
                        break
            rows.append(f"## `harnesses/{name}/`")
            rows.append(f"- harness: `harnesses/{name}/harness/`")
            rows.append(f"- why: `harnesses/{name}/EXPERIENCE.md`")
            if cue:
                rows.append(f"- cue: {cue}")
            rows.append("")
        idx = ddir / "INDEX.md"
        atomic_write_text(str(idx), "\n".join(rows))
        return idx


class HarnessOptimizer:
    """
    Runs harness2's Propose (INV + DOM) -> Probe -> Compose -> Blind Select -> Causal Reflect loop.
    Works with pluggable `propose_fn`, `probe_fn`, `compose_fn`, `select_fn`, `reflect_fn`
    so it can be driven by APEX's LLM clients or tested deterministically offline.
    """

    def __init__(self, library: Optional[CausalExperienceLibrary] = None):
        self.library = library or CausalExperienceLibrary()

    def build_evidence_context(
        self,
        dest: Path,
        *,
        task_prompt: str,
        base_trajectory: str,
        base_tree: Mapping[str, str],
        pool: Sequence[ProbeOutcome] = (),
        domain: str = "general",
    ) -> Path:
        if dest.exists():
            shutil.rmtree(dest, ignore_errors=True)
        dest.mkdir(parents=True, exist_ok=True)
        atomic_write_text(str(dest / "task.md"), task_prompt)
        atomic_write_text(str(dest / "rollouts" / "base.md"), base_trajectory)
        write_tree_to_disk(base_tree, dest / "harness")

        for cand in pool:
            pdir = dest / "pool" / cand.label
            write_tree_to_disk(cand.tree, pdir / "harness")
            diff = diff_trees(base_tree, cand.tree)["unified_diff"]
            atomic_write_text(str(pdir / "harness.diff"), diff)
            atomic_write_text(str(pdir / "rollout.md"), cand.trajectory)
            atomic_write_text(str(pdir / "produced.md"), cand.deliverable_text or "(empty)")

        dom_dir = self.library.domain_dir(domain)
        if dom_dir.is_dir() and (dom_dir / "INDEX.md").is_file():
            shutil.copytree(dom_dir, dest / "library", dirs_exist_ok=True)
        return dest

    @staticmethod
    def _validate_with_repair(
        proposed: Tree,
        fallback: Mapping[str, str],
    ) -> Tuple[Tree, str]:
        candidate = dict(proposed)
        autotrigger_skills(candidate)
        try:
            validate_harness_tree(candidate)
            return candidate, ""
        except ValueError as exc:
            return dict(fallback), str(exc)

    def blind_select(
        self,
        *,
        task_id: str,
        task_prompt: str,
        candidates: Mapping[str, ProbeOutcome],
        select_fn: Optional[Callable[[str, Dict[str, str]], Tuple[str, str]]] = None,
    ) -> SelectionResult:
        delivered = {k: v for k, v in candidates.items() if v.ok and v.delivered and v.deliverable_text.strip()}
        if not delivered:
            first_lbl = sorted(candidates)[0]
            return SelectionResult(chosen_id="", chosen_label=first_lbl, why="no delivered output; fallback", id_map={}, fallback=True)

        id_map = assign_anonymous_ids(list(delivered), task_id=task_id, k=len(delivered), mode="agg")
        anon_artifacts = {anon: delivered[lbl].deliverable_text for anon, lbl in id_map.items()}

        if len(anon_artifacts) == 1:
            only_anon = next(iter(anon_artifacts))
            return SelectionResult(
                chosen_id=only_anon,
                chosen_label=id_map[only_anon],
                why="single delivered final candidate",
                id_map=id_map,
            )

        if select_fn is not None:
            try:
                chosen_anon, why = select_fn(task_prompt, anon_artifacts)
                if chosen_anon in id_map:
                    return SelectionResult(
                        chosen_id=chosen_anon,
                        chosen_label=id_map[chosen_anon],
                        why=why,
                        id_map=id_map,
                    )
            except Exception:
                pass

        # Deterministic fallback: pick non-empty candidate with richest deliverable
        best_anon = max(sorted(anon_artifacts), key=lambda a: len(anon_artifacts[a].strip()))
        return SelectionResult(
            chosen_id=best_anon,
            chosen_label=id_map[best_anon],
            why="deterministic fallback selection by completeness",
            id_map=id_map,
            fallback=True,
        )

    def optimize_from_trajectory(
        self,
        *,
        task_id: str,
        domain: str,
        task_prompt: str,
        steps_log: Sequence[Mapping[str, Any]],
        base_tree: Mapping[str, str],
        probe_fn: Callable[[str, Tree], ProbeOutcome],
        propose_fn: Callable[[str, Path, Tree, Optional[str]], Tuple[Tree, str]],
        compose_fn: Callable[[Path, Tree, Sequence[ProbeOutcome]], Tuple[Tree, str]],
        select_fn: Optional[Callable[[str, Dict[str, str]], Tuple[str, str]]] = None,
        reflect_fn: Optional[Callable[[Path, SelectionResult, Sequence[ProbeOutcome]], Tuple[List[Dict[str, str]], Dict[str, str]]]] = None,
    ) -> Dict[str, Any]:
        """Execute one full Propose(INV+DOM) -> Probe -> Compose -> BlindSelect -> CausalReflect cycle."""
        tmp_root = Path(tempfile.mkdtemp(prefix="apex-hopt-"))
        try:
            base_traj = render_steps_trajectory(steps_log)

            # 1. Propose INV and DOM candidates with 1 validation retry each
            candidates: List[ProbeOutcome] = []
            for dim in ("INV", "DOM"):
                label = dim.lower() + "1"
                ctx_dir = self.build_evidence_context(
                    tmp_root / f"ctx_{label}",
                    task_prompt=task_prompt,
                    base_trajectory=base_traj,
                    base_tree=base_tree,
                    domain=domain,
                )
                err: Optional[str] = None
                chosen_tree = dict(base_tree)
                notes = ""
                for _attempt in range(2):
                    prop_tree, notes = propose_fn(dim, ctx_dir, dict(base_tree), err)
                    validated, err = self._validate_with_repair(prop_tree, base_tree)
                    if not err:
                        chosen_tree = validated
                        break
                outcome = probe_fn(label, chosen_tree)
                outcome.notes = notes
                candidates.append(outcome)

            # 2. Compose final harness from INV + DOM probe contrasts
            comp_ctx = self.build_evidence_context(
                tmp_root / "ctx_agg1",
                task_prompt=task_prompt,
                base_trajectory=base_traj,
                base_tree=base_tree,
                pool=candidates,
                domain=domain,
            )
            comp_raw, comp_notes = compose_fn(comp_ctx, dict(base_tree), candidates)
            comp_tree, comp_err = self._validate_with_repair(comp_raw, base_tree)
            final_outcome = probe_fn("agg1", comp_tree)
            final_outcome.notes = comp_notes
            if comp_err:
                final_outcome.error = comp_err

            # 3. Blind anonymized selection (base vs composed final)
            base_outcome = probe_fn("base1", dict(base_tree))
            sel_pool = {"base1": base_outcome, "agg1": final_outcome}
            selection = self.blind_select(
                task_id=task_id,
                task_prompt=task_prompt,
                candidates=sel_pool,
                select_fn=select_fn,
            )

            # 4. Causal reflection across all candidates
            all_outcomes = [base_outcome, *candidates, final_outcome]
            ref_ctx = self.build_evidence_context(
                tmp_root / "ctx_reflect",
                task_prompt=task_prompt,
                base_trajectory=base_traj,
                base_tree=sel_pool[selection.chosen_label].tree,
                pool=candidates + [final_outcome],
                domain=domain,
            )
            edits: List[Dict[str, str]] = []
            experience: Dict[str, str] = {}
            if reflect_fn is not None:
                edits, experience = reflect_fn(ref_ctx, selection, all_outcomes)
            else:
                # Deterministic structural contrast fallback
                diff = diff_trees(base_tree, comp_tree)
                for rel in diff["added"] + diff["modified"]:
                    verdict = (
                        "helped"
                        if selection.chosen_label == "agg1" and final_outcome.ok and not base_outcome.ok
                        else "confounded"
                    )
                    edits.append({
                        "component": rel,
                        "change": "updated during compose",
                        "observed": f"base_ok={base_outcome.ok}, agg1_ok={final_outcome.ok}",
                        "verdict": verdict,
                    })

            stored_path = None
            if experience:
                stored_path = self.library.add(
                    domain=domain,
                    task_id=task_id,
                    harness_tree=sel_pool[selection.chosen_label].tree,
                    why=selection.why,
                    edits=edits,
                    experience=experience,
                )

            return {
                "ok": final_outcome.ok,
                "chosen_label": selection.chosen_label,
                "chosen_tree": sel_pool[selection.chosen_label].tree,
                "why": selection.why,
                "id_map": selection.id_map,
                "edits": edits,
                "experience": experience,
                "library_entry": str(stored_path) if stored_path else None,
                "diff": diff_trees(base_tree, sel_pool[selection.chosen_label].tree),
            }
        finally:
            shutil.rmtree(tmp_root, ignore_errors=True)
