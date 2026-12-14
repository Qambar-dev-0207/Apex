"use client";

import React, { useState } from "react";
import { Canvas } from "@react-three/fiber";
import {
  ALL_BLOCK_SKINS,
  BlockStateSkin,
  STEP_BLOCKS,
} from "../../../lib/dioramaWorld";
import { StepBlockAsset } from "../../../components/diorama/StepBlockAsset";
import { VerifyGateAsset, VerifyGateState } from "../../../components/diorama/VerifyGateAsset";
import { BackupsDrawerAsset } from "../../../components/diorama/BackupsDrawerAsset";
import { FileTileAsset } from "../../../components/diorama/FileTileAsset";
import { penAudio } from "../../../lib/penAudio";

const SKIN_DESCRIPTIONS: Record<BlockStateSkin, string> = {
  planned: "Pencil grey dashed outline",
  pinned: "Solid outline + pushpin",
  running: "Progressive ink hatch fill",
  verified: "Solid dark ink + tick stamp",
  failed: "Hairline cracks + crimson bleed",
  restored: "Re-extruding inside pencil ghost",
};

export default function DioramaGalleryPage() {
  const [runFill, setRunFill] = useState(0.66);
  const [restoreAmt, setRestoreAmt] = useState(0.75);
  const [gateState, setGateState] = useState<VerifyGateState>("fail");
  const [copyExtract, setCopyExtract] = useState(0.62);
  const [fileMode, setFileMode] = useState<"pristine" | "edited" | "failed" | "restored">("failed");
  const [sfxOn, setSfxOn] = useState(false);

  const toggleSfx = () => {
    const next = penAudio.toggle();
    setSfxOn(next);
  };

  const triggerPassSfx = () => {
    penAudio.markUserGesture();
    setGateState("pass");
    setFileMode("restored");
    penAudio.playGatePassTick();
  };

  const triggerFailSfx = () => {
    penAudio.markUserGesture();
    setGateState("fail");
    setFileMode("failed");
    penAudio.playGateRejectSlam();
  };

  const triggerCopySfx = () => {
    penAudio.markUserGesture();
    setCopyExtract(0.72);
    penAudio.playCopyWhoosh();
  };

  const triggerPinSfx = () => {
    penAudio.markUserGesture();
    penAudio.playPushpinSnap();
  };

  return (
    <main className="min-h-screen bg-[#F4F1EA] text-[#111111] px-6 py-8 max-w-[1440px] mx-auto">
      <header className="border-b border-[rgba(17,17,17,0.18)] pb-4 mb-6 flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <p className="font-mono-label text-[12px] tracking-[0.12em] text-[#525760] uppercase">
            DEV ASSET GALLERY // PHASE 1
          </p>
          <h1 className="font-display text-[40px] leading-tight">
            APEX Diorama Core Props &amp; State Skins
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono-label text-[12px] text-[#525760]">
          <span>1.0 × 0.7 × 0.4 paper-craft blocks · matte ink VFX &amp; Web Audio SFX</span>
          <button
            type="button"
            onClick={toggleSfx}
            className="border border-[#111111] px-3 py-1 bg-[#F4F1EA] text-[#111111] cursor-pointer font-semibold"
          >
            {sfxOn ? "SFX ON" : "SFX OFF"}
          </button>
          <button
            type="button"
            onClick={triggerPinSfx}
            className="border border-[#111111] px-2.5 py-1 bg-[#F4F1EA] text-[#111111] cursor-pointer"
          >
            Pin Snap
          </button>
          <button
            type="button"
            onClick={triggerPassSfx}
            className="border border-[#111111] px-2.5 py-1 bg-[#F4F1EA] text-[#111111] cursor-pointer"
          >
            Gate Pass
          </button>
          <button
            type="button"
            onClick={triggerFailSfx}
            className="border border-[#B91C2E] px-2.5 py-1 bg-[#FDF0F1] text-[#B91C2E] cursor-pointer"
          >
            Fail Slam
          </button>
          <button
            type="button"
            onClick={triggerCopySfx}
            className="border border-[#111111] px-2.5 py-1 bg-[#F4F1EA] text-[#111111] cursor-pointer"
          >
            copy2() Arc
          </button>
        </div>
      </header>

      {/* GALLERY 1: All 6 Step Block State Skins + Local vs Cloud + SNAP Tag */}
      <section className="mb-8 border border-[rgba(17,17,17,0.22)] bg-[#F4F1EA]">
        <div className="p-4 border-b border-[rgba(17,17,17,0.16)] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-mono-label text-[14px] font-semibold uppercase">
              1. Step Block Asset (All 6 State Skins + Local/Cloud Routing + SNAP Tag)
            </h2>
            <p className="font-mono-label text-[12px] text-[#525760] mt-1">
              Left → Right: planned · pinned (SNAP 01) · running · verified (cloud 3-string) · failed · restored
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono-label text-[12px]">
            <label className="flex items-center gap-2">
              <span>Run hatch {(runFill * 100).toFixed(0)}%</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={runFill}
                onChange={(e) => setRunFill(Number(e.target.value))}
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Restore {(restoreAmt * 100).toFixed(0)}%</span>
              <input
                type="range"
                min={0.25}
                max={1}
                step={0.05}
                value={restoreAmt}
                onChange={(e) => setRestoreAmt(Number(e.target.value))}
              />
            </label>
          </div>
        </div>

        <div data-gallery-canvas="blocks" className="w-full h-[390px] relative">
          <Canvas dpr={[1, 2]} camera={{ position: [0, 3.65, 4.45], fov: 33 }}>
            <color attach="background" args={["#F4F1EA"]} />
            {/* Desk mat base */}
            <mesh position={[0, -0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[12, 4]} />
              <meshBasicMaterial color="#EFEBE0" toneMapped={false} />
            </mesh>

            {ALL_BLOCK_SKINS.map((skin, idx) => {
              const x = -3.75 + idx * 1.5;
              // Showcase spec mix: pinned shows SNAP 01 on block 1; verified showcases cloud 3-string lift on block 3
              const spec =
                skin === "verified"
                  ? STEP_BLOCKS[2]
                  : skin === "pinned"
                  ? STEP_BLOCKS[0]
                  : skin === "failed" || skin === "restored"
                  ? STEP_BLOCKS[3]
                  : STEP_BLOCKS[idx % STEP_BLOCKS.length];
              return (
                <StepBlockAsset
                  key={skin}
                  spec={spec}
                  skin={skin}
                  runProgress={runFill}
                  restoreProgress={restoreAmt}
                  showSnapTag={skin === "pinned" && Boolean(spec.snapTag)}
                  cloudLift={spec.route === "cloud" ? 0.36 : 0}
                  position={[x, 0, 0]}
                  rotation={[0, -0.14, 0]}
                  scale={0.92}
                />
              );
            })}
          </Canvas>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-6 border-t border-[rgba(17,17,17,0.16)] divide-x divide-[rgba(17,17,17,0.12)]">
          {ALL_BLOCK_SKINS.map((skin) => (
            <div key={skin} className="p-3 font-mono-label text-[12px]">
              <div className="font-semibold uppercase text-[#111111]">{skin}</div>
              <div className="text-[#525760] mt-0.5">{SKIN_DESCRIPTIONS[skin]}</div>
            </div>
          ))}
        </div>
      </section>

      {/* GALLERY 2: Verify Gate + Backups Drawer + File Tile */}
      <section className="border border-[rgba(17,17,17,0.22)] bg-[#F4F1EA]">
        <div className="p-4 border-b border-[rgba(17,17,17,0.16)] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-mono-label text-[14px] font-semibold uppercase">
              2. Verify Gate, Backups Drawer (`backups/harness_ts/`), &amp; File Tile (`src/calc.py`)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono-label text-[12px]">
            <label className="flex items-center gap-1.5">
              <span>Gate:</span>
              <select
                value={gateState}
                onChange={(e) => setGateState(e.target.value as VerifyGateState)}
                className="border border-[#111111] px-2 py-1 bg-[#F4F1EA]"
              >
                <option value="idle">idle</option>
                <option value="pass">pass (tick)</option>
                <option value="fail">fail (REJECTED)</option>
              </select>
            </label>

            <label className="flex items-center gap-1.5">
              <span>Drawer copy2 {(copyExtract * 100).toFixed(0)}%</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={copyExtract}
                onChange={(e) => setCopyExtract(Number(e.target.value))}
              />
            </label>

            <label className="flex items-center gap-1.5">
              <span>src/calc.py:</span>
              <select
                value={fileMode}
                onChange={(e) =>
                  setFileMode(e.target.value as "pristine" | "edited" | "failed" | "restored")
                }
                className="border border-[#111111] px-2 py-1 bg-[#F4F1EA]"
              >
                <option value="pristine">pristine</option>
                <option value="edited">edited</option>
                <option value="failed">failed (red strike)</option>
                <option value="restored">restored</option>
              </select>
            </label>
          </div>
        </div>

        <div data-gallery-canvas="stations" className="w-full h-[390px] relative">
          <Canvas dpr={[1, 2]} camera={{ position: [0, 2.75, 4.7], fov: 33 }}>
            <color attach="background" args={["#F4F1EA"]} />
            <mesh position={[0, -0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[12, 4]} />
              <meshBasicMaterial color="#EFEBE0" toneMapped={false} />
            </mesh>

            <VerifyGateAsset
              gateState={gateState}
              stampBounce={0.35}
              position={[-2.2, 0, 0]}
              rotation={[0, 0.22, 0]}
              scale={0.95}
            />

            <BackupsDrawerAsset
              activeTabIdx={2}
              copyExtract={copyExtract}
              position={[0.05, 0, -0.05]}
              rotation={[0, -0.18, 0]}
              scale={0.9}
            />

            <FileTileAsset
              editProgress={fileMode === "pristine" ? 0.15 : 1.0}
              failed={fileMode === "failed"}
              restored={fileMode === "restored"}
              position={[2.35, 0, 0.1]}
              rotation={[0, -0.24, 0]}
              scale={1.0}
            />
          </Canvas>
        </div>
      </section>
    </main>
  );
}
