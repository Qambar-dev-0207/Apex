# APEX Armory HUD (Terminal UI)

The APEX Armory HUD is an asynchronous, event-driven Textual + Rich cockpit interface built for Windows Terminal, Linux, and macOS. Core orchestration never imports Textual; all telemetry and agent updates flow over the typed `EventBus` in `src/ui/events.py`.

## Launching

```bash
# Launch live APEX OS with the Armory HUD
python main.py --tui

# Reduced motion / pure ASCII terminal fallback
python main.py --tui --no-anim
python main.py --tui --ascii

# Offline scripted showcase (no API keys, Redis, or Chroma needed)
python -m src.ui.dev.simulator

# Sprite sheet quality previewer (18 mascot poses, logo, 8x8 icons, swarm avatars)
python -m src.ui.pixel.preview
```

---

## Layout & Responsive Breakpoints

```
┌──────────────────────────────────────────────────────────────────────────┐
│ HEADER (HeaderBar): pixel APEX logo | model | mode | spend / budget      │
├───────────────────┬────────────────────────────────┬─────────────────────┤
│ LEFT RAIL         │ CENTER RAIL                    │ RIGHT RAIL          │
│ MascotPanel (16x8)│ ReasoningStream (markdown,     │ TelemetryPanel      │
│                   │   shimmer, Socratic/Steelman)  │ MemoryActivity      │
│ TaskDagView       │                                │ SwarmPanel (8x4)    │
│   + node drawer   │ SandboxLog (stdout/stderr)     │ CodeCompassPanel    │
│                   │                                │ McpStatus           │
│                   │                                │ VoiceWaveform       │
│                   │                                │ EvolvePanel         │
├───────────────────┴────────────────────────────────┴─────────────────────┤
│ INPUT (InputBar): slash autocomplete | history | hints | live HUD clock  │
└──────────────────────────────────────────────────────────────────────────┘
```

| Width (cols) | Layout Mode | Behavior |
| --- | --- | --- |
| `>= 140` | `full` | 3-column Armory cockpit HUD |
| `100 - 139` | `compact` | 2-column HUD (left + center; narrow header) |
| `< 100` | `narrow` | Single-pane tabbed switcher (`Alt+1` / `Alt+2` / `Alt+3` or top buttons) |
| `< 60` | `paused` | Animations automatically pause to eliminate idle render churn |

---

## Keybindings

| Key | Action |
| --- | --- |
| `Tab` / `Shift+Tab` | Move focus across HUD panels |
| `z` or `F11` | Maximize / restore focused panel |
| `c` | Collapse / expand focused panel |
| `Ctrl+P` | Open fuzzy Command Palette |
| `Ctrl+L` | Clear reasoning stream and sandbox log |
| `F1` | Open Keybinding & HUD Help overlay |
| `F2` | Cycle theme (`armory`, `high-contrast`, `colorblind-safe`, `obsidian`) |
| `F3` | Toggle reduced-motion mode (`--no-anim`) |
| `Alt+1` / `Alt+2` / `Alt+3` | Switch narrow-mode panes |
| `Ctrl+C` (twice in 2s) | Safe exit confirmation |

---

## Architecture & Event Schema (`src/ui/events.py`)

```
APEXEngine / Adapters (src/ui/adapters/)
   │  asyncio.to_thread(...) for sync SQLite / psutil / AST / SDK calls
   ▼
EventBus (src/ui/events.py, SCHEMA_VERSION = "1.0.0")
   │  typed pub/sub + Future-backed request_approval()
   ▼
ApexHudApp (src/ui/app.py)
   ├── Mascot cadence <= 24fps (dirty-only, >33ms frame watchdog)
   ├── Data/Clock cadence <= 2Hz (dirty-only)
   └── Auto-pause on blur or width < 60 cols
```

| Event Type | Key Fields | Primary Consumers |
| --- | --- | --- |
| `AgentStateChanged` | `state`, `previous_state`, `message`, `mood`, `cognitive_load` | `MascotPanel`, `HeaderBar` |
| `TaskGraphUpdated` | `action`, `nodes`, `edges`, `node_id`, `status`, `output`, `error` | `TaskDagView` |
| `ToolCallRequested` | `request_id`, `tool`, `action`, `command`, `sandboxed`, `timeout_sec`, `risk_level` | `ToolCallApproval` |
| `ToolCallFinished` | `request_id`, `tool`, `action`, `success`, `output`, `duration_ms` | `SandboxLog` |
| `TokenStream` | `stream_id`, `delta`, `done`, `section`, `model`, `thinking` | `ReasoningStream` |
| `SwarmAgentUpdate` | `agent_name`, `role`, `status`, `progress`, `target`, `artifacts_count` | `SwarmPanel` |
| `MemoryEvent` | `backend`, `operation`, `latency_ms`, `similarity`, `bypassed_llm` | `MemoryActivity` |
| `TelemetryTick` | `cpu_percent`, `ram_percent`, `thermal_c`, `tokens_per_sec`, `session_usd`, `budget_usd` | `TelemetryPanel`, `HeaderBar` |
| `CompassProgress` | `status`, `files_indexed`, `total_files`, `symbols_indexed`, `raw_tokens`, `compressed_tokens` | `CodeCompassPanel` |
| `EvolveProposal` | `proposal_id`, `action`, `title`, `target_file`, `priority`, `diff_text`, `status` | `EvolvePanel` |
| `BudgetGateTriggered` | `daily_spend`, `budget_limit`, `daily_calls`, `call_limit`, `economy_forced` | `TelemetryPanel`, `HeaderBar` |
| `McpServerStatus` | `server`, `status`, `latency_ms`, `tools_count` | `McpStatus` |
| `VoiceLevel` | `level`, `listening`, `wake_word_detected`, `transcript`, `connected` | `VoiceWaveform` |
| `ErrorEvent` / `RecoveredEvent` | `severity`, `source_component`, `message`, `recovery_ms` | `ErrorBanner`, `MascotPanel` |
| `BootStepEvent` | `layer`, `status`, `latency_ms`, `detail` | `BootSequence` |
| `ToastEvent` | `level`, `title`, `message`, `duration_sec` | `ToastCenter` |
| `SandboxOutputEvent` | `run_id`, `stream`, `text`, `elapsed_sec`, `timeout_sec`, `finished` | `SandboxLog` |

---

## How to Add a HUD Widget

1. Create `src/ui/widgets/my_widget.py` subclassing `Static` or `VerticalScroll` with `can_focus = True` and `classes="hud-panel"`.
2. Accept `bus: EventBus` and `theme_name: str = "armory"` in `__init__`. Do **not** hardcode `#rrggbb` hex literals anywhere; resolve colors exclusively via `get_theme(self.theme_name)` from `src/ui/theme.py`.
3. Subscribe in `on_mount()` using `self.bus.subscribe(...)` and store unsubscribe callbacks to call in `on_unmount()`.
4. Implement `set_theme_name(self, theme_name: str) -> None` so `F2` live theme cycling updates your panel immediately.
5. Maintain a `_dirty` flag so `refresh_view()` only repaints when visible state actually changes.
6. Yield your widget in `ApexHudApp.compose()` in `src/ui/app.py`.

## How to Add a Pixel Sprite or Mascot Pose

1. Add a JSON sprite file under `src/ui/pixel/sprites/mascot/<state>.json` with `width: 16`, `height: 16`, `ascii_fallback`, and a `frames` list of `{"duration_ms": <int>, "grid": [16 rows of 16 palette chars]}`.
2. Valid palette keys are defined centrally in `PIXEL_RGB_PALETTE` in `src/ui/theme.py` (`' '` transparent, `.` tan, `=` shadow tan, `#` slate, `O` gold, `W` white, `R` crimson, `G` green, `C` cyan, `B` blue, `U` amber, `M` magenta, `D` steel, `S` silver).
3. Optionally register a pose tint in `STATE_TINTS` in `src/ui/theme.py` and matching ASCII fallback in `ApexMascot.STATES` / `ApexMascot._PIXEL_GRIDS` in `src/core/animations.py`.
4. Preview and verify visually before committing:

```bash
python -m src.ui.pixel.preview --state <state>
python -m src.ui.pixel.preview --ascii --state <state> --once
```
