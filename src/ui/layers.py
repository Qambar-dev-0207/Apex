"""
Canonical 24-cell cognitive/execution Layer Registry for APEX Armory HUD v2.

Derivation note (honest audit of `architecture.md` vs `README.md`):
- `architecture.md` describes subsystems narratively across 7 sections (`Input pipeline`,
  `Brain layer`, `Memory layer`, `Tools layer`, `Knowledge & evolution`,
  `Hardware & senses`, `Awareness & Failure handling`) without numbering 24 layers.
- `README.md` lines 203-233 (`The 24-Layer Sovereign Stack`) enumerates 25 rows
  (`L1..L24` omitting `L5` while adding `L5B` and `L10B`).
- Therefore, `APEX_LAYERS` exposes 24 clean 6x4 HUD matrix cells grouped into the 4 tiers
  matching the actual code modules in `src/` (combining `Self-Evolution` + `KnowledgeForge`
  and preserving `L5B` Sandbox & `L10B` Swarm faithfully without inventing unbacked layers).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List


@dataclass(frozen=True)
class LayerSpec:
    layer_id: str
    code: str
    name: str
    tier: int
    tier_name: str
    module: str


ARCHITECTURE_DERIVATION_NOTE = (
    "architecture.md does not enumerate 24 numbered layers; README.md lines 203-233 "
    "lists 25 rows (L1..L24 omitting L5, plus L5B and L10B). "
    "APEX_LAYERS maps 24 real code subsystems cleanly across 4 tiers (6x4 matrix)."
)


APEX_LAYERS: List[LayerSpec] = [
    # Tier 1: Strategic Cognition (6 cells -> Row 0)
    LayerSpec("L1", "RFX", "Reflex & Intent Router", 1, "Cognition", "src/core/reflex.py"),
    LayerSpec("L3", "DAG", "ThinkingPath Orchestrator", 1, "Cognition", "src/models/thinking_path.py"),
    LayerSpec("L14", "SOC", "Socratic Reasoning Gate", 1, "Cognition", "src/services/think_partner.py"),
    LayerSpec("L17", "THK", "Proactive ThinkPartner", 1, "Cognition", "src/services/think_partner.py"),
    LayerSpec("L18", "STL", "Steelman & Genius Critique", 1, "Cognition", "src/services/genius_mode.py"),
    LayerSpec("L22", "EMO", "Emotional Core & Load", 1, "Cognition", "src/services/cognitive.py"),

    # Tier 2: Sovereign Persistence (6 cells -> Row 1)
    LayerSpec("L2", "MEM", "Hybrid Memory Manager", 2, "Persistence", "src/services/memory.py"),
    LayerSpec("L9", "SUM", "Summarize-Before-Drop", 2, "Persistence", "src/services/memory.py"),
    LayerSpec("L10", "KGR", "Knowledge Graph Map", 2, "Persistence", "src/services/cognitive_graph.py"),
    LayerSpec("L12", "CCH", "Semantic Response Cache", 2, "Persistence", "src/services/memory.py"),
    LayerSpec("L13", "AST", "AST Code Compass", 2, "Persistence", "src/services/code_compass.py"),
    LayerSpec("L24", "WSP", "Workspace Isolation", 2, "Persistence", "src/tools/workspace.py"),

    # Tier 3: High-Throughput Execution (6 cells -> Row 2)
    LayerSpec("L4", "EXE", "ParallelExecutor TaskGroup", 3, "Execution", "src/routers/router.py"),
    LayerSpec("L5B", "SBX", "Isolated Code Sandbox", 3, "Execution", "src/tools/sandbox.py"),
    LayerSpec("L6", "FLB", "3-Tier Brain Failover", 3, "Execution", "src/models/fallback_path.py"),
    LayerSpec("L7", "COD", "3-Stage Coding Pipeline", 3, "Execution", "src/services/coding.py"),
    LayerSpec("L8", "ASM", "Response Assembler", 3, "Execution", "src/services/delivery.py"),
    LayerSpec("L10B", "SWM", "Multi-Agent Swarm", 3, "Execution", "src/services/swarm.py"),

    # Tier 4: Sensory, Self-Evo & Telemetry (6 cells -> Row 3)
    LayerSpec("L20", "EVO", "SelfEvolver & KnowledgeForge", 4, "Sensory & Evo", "src/services/self_evolution.py"),
    LayerSpec("L21", "HRN", "Autonomous AgentHarness", 4, "Sensory & Evo", "src/core/harness.py"),
    LayerSpec("L11", "HW", "Hardware Monitor & Gate", 4, "Sensory & Evo", "src/tools/hardware.py"),
    LayerSpec("L15", "TEL", "SQLite Telemetry & Spend", 4, "Sensory & Evo", "src/core/telemetry.py"),
    LayerSpec("L16", "VIS", "Retina Vision & Audio", 4, "Sensory & Evo", "src/tools/vision.py"),
    LayerSpec("L19", "HUD", "TimeContext, Hooks & Mascot", 4, "Sensory & Evo", "src/core/time_context.py"),
]

LAYER_BY_ID: Dict[str, LayerSpec] = {layer.layer_id: layer for layer in APEX_LAYERS}

# Map common subsystem source names to layer_ids so real events illuminate cells automatically
COMPONENT_TO_LAYER: Dict[str, str] = {
    "reflex": "L1",
    "router": "L1",
    "thinking_path": "L3",
    "think_partner": "L17",
    "socratic": "L14",
    "steelman": "L18",
    "genius": "L18",
    "cognitive": "L22",
    "memory": "L2",
    "redis": "L2",
    "redismanager": "L2",
    "chroma": "L2",
    "chromamanager": "L2",
    "summarize": "L9",
    "knowledge": "L10",
    "cache": "L12",
    "code_compass": "L13",
    "compass": "L13",
    "workspace": "L24",
    "parallel_executor": "L4",
    "executor": "L4",
    "sandbox": "L5B",
    "fallback": "L6",
    "coding": "L7",
    "assembler": "L8",
    "swarm": "L10B",
    "self_evolver": "L20",
    "forge": "L20",
    "harness": "L21",
    "hardware": "L11",
    "telemetry": "L15",
    "telemetry_poller": "L15",
    "vision": "L16",
    "retina": "L16",
    "voice": "L16",
    "time_context": "L19",
    "hooks": "L19",
    "hud": "L19",
    "mcp_client": "L4",
}


def resolve_layer_id(layer_id: str | None, source: str = "", tool: str = "") -> str | None:
    """Resolve an explicit `layer_id` or infer cleanly from real event source/tool names."""
    if layer_id and layer_id.upper() in LAYER_BY_ID:
        return layer_id.upper()
    for candidate in (source, tool):
        key = (candidate or "").strip().lower()
        if not key:
            continue
        if key in COMPONENT_TO_LAYER:
            return COMPONENT_TO_LAYER[key]
        for token, lid in COMPONENT_TO_LAYER.items():
            if token in key:
                return lid
    return None
