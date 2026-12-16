import React from "react";
import { getShotState } from "../../../lib/shots";
import {
  DIORAMA_ALLOWED_STRINGS,
  DRAWER_DATA,
  EXTERNAL_SLIP_DATA,
  FILE_TILE_DATA,
  GATE_DATA,
  STEP_BLOCKS,
  evaluateDioramaWorld,
} from "../../../lib/dioramaWorld";

function resolveVerb(shotIndex: number, activeStation: string | null): string {
  if (shotIndex === 1) return "PLAN";
  if (shotIndex === 2) return "SNAPSHOT";
  if (shotIndex === 3) return "RUN + VERIFY";
  if (shotIndex === 4) return "VERIFY FAILED";
  if (shotIndex === 5) return activeStation === "VERIFY" ? "VERIFY FAILED" : "RESTORE";
  return "OUTSIDE_DIORAMA";
}

export default function ExplainCheckPage() {
  const samples = Array.from({ length: 41 }, (_, i) => {
    const p = Number((i * 0.025).toFixed(3));
    const shotState = getShotState(p);
    const w = evaluateDioramaWorld(shotState.activeIndex, shotState.localProgress);
    const verb =
      w.active && w.shotIndex === 1 && w.harnessRig.showWrapVerbs
        ? "WRAP (HARNESS)"
        : w.active
          ? resolveVerb(w.shotIndex, w.lane.activeStation)
          : "STORYBOARD_CARD";
    const rowLabels =
      shotState.activeIndex === 0
        ? ["AI agent"]
        : w.visibleLabels;
    return {
      p,
      shotCode: shotState.shot.code,
      shotTitle: shotState.shot.title,
      localProgress: Number(shotState.localProgress.toFixed(3)),
      activeDiorama: w.active,
      verb,
      visibleLabels: rowLabels,
      labelCount: rowLabels.length,
      tetherState: !w.harnessRig.visible
        ? w.harnessRig.showAgentTag
          ? "free (AI agent)"
          : "—"
        : w.harnessRig.penRested
          ? "retract / rested"
          : w.harnessRig.spoolWind > 0.05
            ? `reeling (${Math.round(w.harnessRig.spoolWind * 100)}%)`
            : w.harnessRig.tetherTaut >= 0.85
              ? "TAUT (catch)"
              : w.harnessRig.tetherClipped
                ? "slack"
                : "unclipped",
      blockSkins: w.blocks.map((b) => b.skin),
      gateState: w.verifyGate.gateState,
      fileState: w.fileTile.failed ? "failed" : w.fileTile.restored ? "restored" : w.fileTile.visible ? "clean" : "detaching",
      externalSlipStatic:
        !w.externalSlip.visible ||
        (Math.abs(w.externalSlip.position[0] - 1.24) < 0.001 &&
          Math.abs(w.externalSlip.position[2] - 0.58) < 0.001),
    };
  });

  const maxLabelsObserved = Math.max(...samples.map((s) => s.labelCount));

  const sourceGroups = [
    { group: "Step Blocks", items: STEP_BLOCKS.map((b) => ({ str: b.label, src: b.repoSource })) },
    {
      group: "File Tile",
      items: [
        { str: FILE_TILE_DATA.filename, src: FILE_TILE_DATA.repoSource },
        ...FILE_TILE_DATA.lines.map((l) => ({ str: l, src: FILE_TILE_DATA.repoSource })),
        { str: FILE_TILE_DATA.failAnnotation, src: FILE_TILE_DATA.repoSource },
      ],
    },
    {
      group: "Backups Drawer",
      items: [
        { str: DRAWER_DATA.label, src: DRAWER_DATA.repoSource },
        { str: DRAWER_DATA.copyArcLabel, src: DRAWER_DATA.repoSource },
      ],
    },
    {
      group: "Verify Gate & Slip",
      items: [
        { str: GATE_DATA.stationLabel, src: GATE_DATA.repoSource },
        { str: GATE_DATA.stampLabel, src: GATE_DATA.repoSource },
        { str: EXTERNAL_SLIP_DATA.title, src: EXTERNAL_SLIP_DATA.repoSource },
        { str: EXTERNAL_SLIP_DATA.stamp, src: EXTERNAL_SLIP_DATA.repoSource },
      ],
    },
  ];

  return (
    <main className="min-h-screen bg-[#F4F1EA] text-[#111111] px-6 py-8 max-w-[1440px] mx-auto space-y-8">
      <header className="border-b border-[rgba(17,17,17,0.2)] pb-4 space-y-1">
        <p className="font-mono-label text-[12px] tracking-[0.12em] uppercase text-[#525760]">
          DIORAMA VERIFICATION // PHASE 5
        </p>
        <h1 className="font-display text-[36px] leading-tight">
          Progress Step Verb &amp; Label Explain-Check
        </h1>
        <p className="font-mono-label text-[12px] text-[#33373E]">
          Samples p in [0.000..1.000] (step 0.025) · Max simultaneous labels observed:{" "}
          <strong>{maxLabelsObserved} / 6</strong> · Permitted dictionary size:{" "}
          <strong>{DIORAMA_ALLOWED_STRINGS.length}</strong>
        </p>
      </header>

      <section className="overflow-x-auto border border-[rgba(17,17,17,0.2)] bg-[#FAF7EE]">
        <table className="w-full text-left border-collapse font-mono-label text-[11.5px]">
          <thead>
            <tr className="border-b border-[rgba(17,17,17,0.22)] bg-[#EAE3D2]">
              <th className="p-2.5">p</th>
              <th className="p-2.5">Shot</th>
              <th className="p-2.5">Active Verb</th>
              <th className="p-2.5">Labels (N &lt;= 6)</th>
              <th className="p-2.5">Tether / Rig</th>
              <th className="p-2.5">Block Skins (1..5)</th>
              <th className="p-2.5">Gate</th>
              <th className="p-2.5">File Tile</th>
              <th className="p-2.5">API Slip</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[rgba(17,17,17,0.12)]">
            {samples.map((row) => (
              <tr key={row.p} data-explain-p={row.p} data-explain-shot={row.shotCode}>
                <td className="p-2 tabular-nums">{row.p.toFixed(3)}</td>
                <td className="p-2 whitespace-nowrap">
                  {row.shotCode} {row.shotTitle}
                </td>
                <td className="p-2 font-semibold whitespace-nowrap">{row.verb}</td>
                <td className="p-2">
                  {row.visibleLabels.length > 0
                    ? `[${row.labelCount}] ${row.visibleLabels.join(" · ")}`
                    : "— (Shot 07 / 08)"}
                </td>
                <td className="p-2 whitespace-nowrap">{row.tetherState}</td>
                <td className="p-2">
                  {row.activeDiorama ? row.blockSkins.join(", ") : "—"}
                </td>
                <td className="p-2">{row.activeDiorama ? row.gateState : "—"}</td>
                <td className="p-2">{row.activeDiorama ? row.fileState : "—"}</td>
                <td className="p-2">{row.externalSlipStatic ? "STATIC OK" : "MOVED!"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="space-y-3">
        <h2 className="font-mono-label text-[13px] font-semibold uppercase">
          Repo Source Mapping (Zero Invented Strings)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sourceGroups.map((g) => (
            <div key={g.group} className="border border-[rgba(17,17,17,0.2)] p-3.5 bg-[#FAF7EE] space-y-2">
              <h3 className="font-mono-label text-[12px] font-bold uppercase">{g.group}</h3>
              <ul className="space-y-1 font-mono-label text-[11px] text-[#33373E]">
                {g.items.map((it) => (
                  <li key={it.str}>
                    <code>{it.str}</code> &rarr; {it.src}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
