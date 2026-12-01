import os
import json
import asyncio
from pathlib import Path
from typing import Dict, Any, List, Optional


SCRUB_HOOK_ENV = frozenset({
    "GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY",
    "MIMO_API_KEY", "GROQ_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY",
    "ANTHROPIC_AUTH_TOKEN", "OPENROUTER_API_KEY", "MINIMAX_API_KEY",
    "GITHUB_TOKEN", "GH_TOKEN", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY",
    "AWS_SESSION_TOKEN", "SLACK_BOT_TOKEN", "SLACK_WEBHOOK_URL",
})


class HookManager:
    """
    Claude-Code / harness2-compatible lifecycle hook system.
    Loads hooks from .apex/hooks.json (project) and ~/.apex/hooks.json (global).

    Supports both flat APEX format:
      { "PostToolUse": [ {"matcher": "shell", "command": "..."} ] }
    and nested Claude-Code / Codex format:
      { "hooks": { "PostToolUse": [ {"matcher": "Bash", "hooks": [{"type": "command", "command": "..."}]} ] } }

    A PreToolUse or PostToolUse command that prints JSON {"decision": "block", "reason": "..."}
    blocks or injects its corrective reason back into the agent loop.
    """

    EVENTS = {
        "SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse", "Stop",
        # Forge lifecycle
        "ForgeCycleStart", "ForgeCycleDone",
        "ApexPaperFound",       # fired per applicable paper ingested
        "ApexEcosystemNew",     # fired when eco scan finds applicable items
        "ForgeProposalAdded",   # fired when synthesizer enqueues new proposals
        "ForgeApplied",         # fired after a proposal is successfully applied
        "ForgeRolledBack",      # fired after a regression rollback
        # Ambient Layer
        "AmbientScreenChange",
        "AmbientClipboardChange",
        "AmbientFileChange",
    }

    def __init__(self, project_root: Optional[str] = None):
        self.project_root = project_root or os.getcwd()
        self.hooks: Dict[str, List[Dict[str, Any]]] = {e: [] for e in self.EVENTS}
        self._load()

    def _load(self):
        global_path = Path.home() / ".apex" / "hooks.json"
        project_path = Path(self.project_root) / ".apex" / "hooks.json"
        for p in (global_path, project_path):
            if p.exists():
                try:
                    data = json.loads(p.read_text(encoding="utf-8"))
                    if not isinstance(data, dict):
                        continue
                    event_map = data.get("hooks") if isinstance(data.get("hooks"), dict) else data
                    for event, entries in event_map.items():
                        if event not in self.EVENTS or not isinstance(entries, list):
                            continue
                        for entry in entries:
                            if not isinstance(entry, dict):
                                continue
                            # Support nested Claude-Code/Codex matcher -> hooks[] list
                            if isinstance(entry.get("hooks"), list):
                                matcher = entry.get("matcher")
                                for sub in entry["hooks"]:
                                    if isinstance(sub, dict) and sub.get("type", "command") == "command" and sub.get("command"):
                                        self.hooks[event].append({
                                            "matcher": matcher,
                                            "command": sub["command"],
                                        })
                            elif entry.get("command"):
                                self.hooks[event].append(entry)
                except Exception as e:
                    print(f"[Hooks] Failed to load {p}: {e}")

    async def fire(self, event: str, context: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
        if event not in self.EVENTS:
            return []
        ctx = context or {}
        results: List[Dict[str, Any]] = []
        for entry in self.hooks.get(event, []):
            matcher = entry.get("matcher")
            if matcher and not self._matches(matcher, ctx):
                continue
            cmd = entry.get("command")
            if not cmd:
                continue
            res = await self._run(cmd, ctx)
            results.append(res)
        return results

    async def evaluate(self, event: str, context: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        """Run hooks for `event` and aggregate any {"decision": "block", "reason": ...} verdicts."""
        results = await self.fire(event, context)
        reasons = [r["reason"] for r in results if r.get("blocked") and r.get("reason")]
        blocked = any(r.get("blocked") for r in results)
        return {
            "blocked": blocked,
            "reasons": reasons,
            "reason": "; ".join(reasons) if reasons else ("Blocked by hook" if blocked else ""),
            "results": results,
        }

    def _matches(self, matcher: str, ctx: Dict[str, Any]) -> bool:
        if matcher == "*":
            return True
        for _, v in ctx.items():
            if isinstance(v, str) and (matcher == v or matcher in v):
                return True
        return False

    @staticmethod
    def _parse_decision(stdout: str) -> Dict[str, Any]:
        """Parse optional Claude-Code/harness2 JSON verdict from hook stdout."""
        s = (stdout or "").strip()
        if not s:
            return {"blocked": False, "reason": ""}
        for candidate in (s, *(ln.strip() for ln in reversed(s.splitlines()) if ln.strip().startswith("{"))):
            try:
                doc = json.loads(candidate)
            except json.JSONDecodeError:
                continue
            if isinstance(doc, dict):
                decision = str(doc.get("decision") or "").strip().lower()
                if decision in ("block", "deny"):
                    reason = str(doc.get("reason") or "Blocked by hook policy").strip()
                    return {"blocked": True, "reason": reason}
                return {"blocked": False, "reason": str(doc.get("reason") or "").strip()}
        return {"blocked": False, "reason": ""}

    async def _run(self, cmd: str, ctx: Dict[str, Any]) -> Dict[str, Any]:
        clean_env = {k: v for k, v in os.environ.items() if k not in SCRUB_HOOK_ENV}
        payload_str = json.dumps(ctx, default=str)[:8000]
        env = {**clean_env, "APEX_HOOK_CONTEXT": payload_str[:4000]}
        try:
            proc = await asyncio.create_subprocess_shell(
                cmd,
                env=env,
                stdin=asyncio.subprocess.PIPE,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            try:
                stdout, stderr = await asyncio.wait_for(
                    proc.communicate(input=payload_str.encode("utf-8")),
                    timeout=20,
                )
            except asyncio.TimeoutError:
                proc.kill()
                return {"success": False, "blocked": False, "reason": "", "error": "hook timeout", "command": cmd}
            out_str = stdout.decode("utf-8", errors="ignore")
            err_str = stderr.decode("utf-8", errors="ignore")
            verdict = self._parse_decision(out_str)
            return {
                "success": proc.returncode == 0,
                "blocked": verdict["blocked"],
                "reason": verdict["reason"],
                "output": out_str,
                "error": err_str if proc.returncode else None,
                "command": cmd,
            }
        except Exception as e:
            return {"success": False, "blocked": False, "reason": "", "error": str(e), "command": cmd}
