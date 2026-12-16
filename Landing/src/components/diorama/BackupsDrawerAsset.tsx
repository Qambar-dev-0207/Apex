"use client";

import React, { useEffect, useMemo } from "react";
import {
  buildDrawerFaceTexture,
  buildDrawerTabTex,
  buildFileTileTexture,
} from "../../lib/dioramaMaterials";
import { DRAWER_DATA } from "../../lib/dioramaWorld";
import { getPerfFlags } from "../../lib/perfFlags";
import { SEMANTIC_TOKENS } from "../../lib/tokens";
import { PaperBoxEdges } from "./PaperPrimitives";
import { CopyArcTrailVfx, PaperDustVfx } from "./DioramaVfx";

export interface BackupsDrawerAssetProps {
  /** Index 0..3 highlighted tab (e.g. CKPT 01..04) */
  activeTabIdx?: number;
  /** 0..1 copy-extraction arc progress (original stays inside slot 03) */
  copyExtract?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}

/**
 * Slotted archival drawer labeled "backups/harness_ts/" with index tabs 01..04.
 * Holds a clean snapshot of src/calc.py in slot 03 and yields an extracted copy
 * while the original stays seated inside (shutil.copy2 copies, never moves).
 */
export function BackupsDrawerAsset({
  activeTabIdx = 2,
  copyExtract = 0,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}: BackupsDrawerAssetProps) {
  const faceTex = useMemo(() => buildDrawerFaceTexture(), []);
  const snapshotTex = useMemo(
    () => buildFileTileTexture({ editProgress: 1, failed: false, restored: false }),
    []
  );
  const tabTextures = useMemo(
    () => DRAWER_DATA.tabs.map((tab, i) => buildDrawerTabTex(tab, i === activeTabIdx)),
    [activeTabIdx]
  );

  useEffect(() => () => faceTex.dispose(), [faceTex]);
  useEffect(() => () => snapshotTex.dispose(), [snapshotTex]);
  useEffect(() => {
    return () => tabTextures.forEach((t) => t.dispose());
  }, [tabTextures]);

  const ext = Math.max(0, Math.min(1, copyExtract));
  const arcY = 0.34 + ext * 0.44 + Math.sin(ext * Math.PI) * 0.34;
  const arcX = ext * 1.18;
  const arcZ = ext * 0.25;

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Contact Shadow */}
      {!getPerfFlags().off.shadows && (
        <mesh position={[0.07, 0.005, 0.08]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.64, 1.18]} />
          <meshBasicMaterial color="#CFC7B4" transparent opacity={0.62} toneMapped={false} />
        </mesh>
      )}

      {/* Outer Cobalt-Trimmed APEX Archival Box */}
      <group position={[0, 0.26, 0]}>
        <mesh>
          <boxGeometry args={[1.52, 0.52, 1.08]} />
          <meshBasicMaterial color={SEMANTIC_TOKENS.cobalt.wash} toneMapped={false} />
        </mesh>
        <PaperBoxEdges width={1.52} height={0.52} depth={1.08} color={SEMANTIC_TOKENS.cobalt.ink} />
      </group>

      {/* Open Top Inner Cavity Liner */}
      <mesh position={[0, 0.522, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.4, 0.96]} />
        <meshBasicMaterial color="#272A32" toneMapped={false} />
      </mesh>

      {/* Front Nameplate "backups/harness_ts/" */}
      <mesh position={[0, 0.26, 0.545]}>
        <planeGeometry args={[1.42, 0.44]} />
        <meshBasicMaterial map={faceTex} toneMapped={false} />
      </mesh>

      {/* 4 Manila Divider Sleeves + Stair-Stepped Right-Edge Index Tabs 01..04 */}
      {DRAWER_DATA.tabs.map((tab, i) => {
        const zPos = -0.34 + i * 0.23;
        const isTarget = i === activeTabIdx;
        const tabStepY = 0.22 - i * 0.04;
        return (
          <group key={tab} position={[0, 0.44 + (isTarget ? 0.05 : 0), zPos]}>
            <mesh>
              <boxGeometry args={[1.34, 0.28, 0.04]} />
              <meshBasicMaterial
                color={isTarget ? SEMANTIC_TOKENS.amber.wash : "#E5DEC9"}
                toneMapped={false}
              />
            </mesh>
            <PaperBoxEdges
              width={1.34}
              height={0.28}
              depth={0.04}
              color={isTarget ? SEMANTIC_TOKENS.amber.textSafe : SEMANTIC_TOKENS.cobalt.ink}
            />

            {/* Right-edge stair-stepped index tab so all 01..04 tabs remain visible */}
            <mesh position={[0.74, tabStepY, 0]}>
              <boxGeometry args={[0.26, 0.16, 0.03]} />
              <meshBasicMaterial
                color={isTarget ? SEMANTIC_TOKENS.amber.highlighter : "#EAE3D2"}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0.74, tabStepY, 0.02]}>
              <planeGeometry args={[0.24, 0.15]} />
              <meshBasicMaterial map={tabTextures[i]} toneMapped={false} />
            </mesh>
          </group>
        );
      })}

      {/* Original Clean Snapshot Tile STAYING INSIDE Slot 03 */}
      <group position={[-0.08, 0.48, 0.12]} rotation={[-0.14, 0, 0]}>
        <mesh>
          <boxGeometry args={[0.92, 0.34, 0.02]} />
          <meshBasicMaterial color="#F4F1EA" toneMapped={false} />
        </mesh>
        <mesh position={[0, 0, 0.012]}>
          <planeGeometry args={[0.88, 0.31]} />
          <meshBasicMaterial map={snapshotTex} toneMapped={false} />
        </mesh>
      </group>

      {/* Extracted COPY Tile arcing outward via shutil.copy2() when copyExtract > 0 */}
      {ext > 0.01 && (
        <group
          position={[-0.08 + arcX, arcY, 0.12 + arcZ]}
          rotation={[-0.14 - ext * 1.15, 0, ext * 0.12]}
        >
          <mesh>
            <boxGeometry args={[0.96, 0.38, 0.025]} />
            <meshBasicMaterial color="#F4F1EA" toneMapped={false} />
          </mesh>
          <mesh position={[0, 0, 0.014]}>
            <planeGeometry args={[0.92, 0.35]} />
            <meshBasicMaterial map={snapshotTex} toneMapped={false} />
          </mesh>
          <PaperBoxEdges width={0.96} height={0.38} depth={0.025} color={SEMANTIC_TOKENS.cobalt.ink} />
        </group>
      )}

      {/* Dashed amber-ink trajectory + paper flecks for shutil.copy2() extraction */}
      {ext > 0.02 && (
        <>
          <CopyArcTrailVfx progress={ext} color={SEMANTIC_TOKENS.cobalt.ink} />
          <PaperDustVfx active spreadX={0.5} height={0.6} position={[arcX * 0.4, 0.45, 0.18]} />
        </>
      )}
    </group>
  );
}
