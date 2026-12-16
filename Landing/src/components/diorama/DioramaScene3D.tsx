"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import {
  DRAWER_DATA,
  DioramaWorldState,
  STEP_BLOCKS,
  evaluateDioramaWorld,
} from "../../lib/dioramaWorld";
import {
  buildExternalSlipTex,
  buildFileTileTexture,
  buildGateSignTexture,
  buildLuggageTagTexture,
  buildPlanNoteTexture,
} from "../../lib/dioramaMaterials";
import { getEffectiveProgress } from "../../lib/scrollStore";
import { getPerfFlags } from "../../lib/perfFlags";
import { getShotState } from "../../lib/shots";
import { getRewindBeat } from "../../lib/rewind";
import { updateShotSync } from "../../lib/shotSyncStore";
import { penAudio } from "../../lib/penAudio";
import { triggerHapticPulse } from "../../lib/touchFeatures";
import { SEMANTIC_TOKENS } from "../../lib/tokens";
import { StepBlockAsset } from "./StepBlockAsset";
import { BackupsDrawerAsset } from "./BackupsDrawerAsset";
import { FileTileAsset } from "./FileTileAsset";
import { VerifyGateAsset } from "./VerifyGateAsset";
import { AnatomyBlockBeat } from "./AnatomyBlockBeat";
import { DependencyCords } from "./DependencyCords";
import { CopyArcTrailVfx } from "./DioramaVfx";
import { HarnessRigAsset } from "./HarnessRigAsset";
import { PaperBoxEdges, PaperPlaneEdges } from "./PaperPrimitives";

declare global {
  interface Window {
    __APEX_DIORAMA_METRICS__?: {
      active: boolean;
      shotIndex: number;
      localProgress: number;
      visibleLabels: string[];
      labelCount: number;
      blockWidthsPx: number[];
      minBlockWidthPx: number;
      anatomyActive: boolean;
    };
  }
}

/**
 * Unified persistent 3D Diorama for Shots 02-06 driven purely by evaluateDioramaWorld(p).
 * Phase 2 implements Shot 02 (Anatomy + Plan Sheet + Folding Blocks + Cords + Pushpins)
 * and Shot 03 (Snapshot Tags + backups/harness_ts/ Drawer + Disk Copy).
 */
export function DioramaScene3D({
  penPositionRef,
  isPortrait = false,
}: {
  penPositionRef: React.RefObject<THREE.Group | null>;
  isPortrait?: boolean;
}) {
  const { size } = useThree();
  const [worldSnapshot, setWorldSnapshot] = useState<DioramaWorldState>(() =>
    evaluateDioramaWorld(0, 0)
  );
  const lastBucketKeyRef = useRef<string>("");
  const lastPinnedCountRef = useRef<number>(0);
  const lastVerifiedCountRef = useRef<number>(0);
  const lastTabIdxRef = useRef<number>(-1);
  const lastGateStateRef = useRef<string>("idle");
  const lastCopyActiveRef = useRef<boolean>(false);

  const blockGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const anatomyGroupRef = useRef<THREE.Group | null>(null);
  const projBox = useMemo(() => new THREE.Box3(), []);
  const projVec = useMemo(() => new THREE.Vector3(), []);

  // Pre-cached persistent textures for PLAN sheet note, lane signs, external slip, copy2 badge, tags & tiles
  const planNoteTex = useMemo(() => buildPlanNoteTexture(), []);
  const snapStationTex = useMemo(() => buildGateSignTexture("SNAPSHOT", "station"), []);
  const runStationTex = useMemo(() => buildGateSignTexture("RUN", "station"), []);
  const restoreStationTex = useMemo(() => buildGateSignTexture("RESTORE", "station"), []);
  const copyArcBadgeTex = useMemo(
    () => buildGateSignTexture(DRAWER_DATA.copyArcLabel, "station"),
    []
  );
  const externalSlipTex = useMemo(() => buildExternalSlipTex(), []);
  const snapCopyTex = useMemo(
    () => buildFileTileTexture({ editProgress: 0, failed: false, restored: false }),
    []
  );
  const flyingTagTextures = useMemo(
    () => ({
      "SNAP 01": buildLuggageTagTexture("SNAP 01"),
      "SNAP 02": buildLuggageTagTexture("SNAP 02"),
      "SNAP 03": buildLuggageTagTexture("SNAP 03"),
    }),
    []
  );

  useEffect(() => () => planNoteTex.dispose(), [planNoteTex]);
  useEffect(() => () => snapStationTex.dispose(), [snapStationTex]);
  useEffect(() => () => runStationTex.dispose(), [runStationTex]);
  useEffect(() => () => restoreStationTex.dispose(), [restoreStationTex]);
  useEffect(() => () => copyArcBadgeTex.dispose(), [copyArcBadgeTex]);
  useEffect(() => () => externalSlipTex.dispose(), [externalSlipTex]);
  useEffect(() => () => snapCopyTex.dispose(), [snapCopyTex]);
  useEffect(() => {
    return () => {
      Object.values(flyingTagTextures).forEach((t) => t.dispose());
    };
  }, [flyingTagTextures]);

  useFrame((state) => {
    const p = getEffectiveProgress();
    const shotState = getShotState(p);
    const w = evaluateDioramaWorld(shotState.activeIndex, shotState.localProgress);

    // Discrete quantized key avoids unnecessary React re-renders between scroll milestones
    const qLp = Math.round(shotState.localProgress * 40);
    const key = w.active ? `${w.shotIndex}:${qLp}` : "inactive";

    if (key !== lastBucketKeyRef.current) {
      lastBucketKeyRef.current = key;
      setWorldSnapshot(w);

      // Gesture-gated tactile SFX on discrete beats
      if (w.active) {
        const pinnedCount = w.blocks.filter((b) => b.skin === "pinned").length;
        if (w.shotIndex === 1 && pinnedCount > lastPinnedCountRef.current) {
          penAudio.playPushpinSnap();
        }
        lastPinnedCountRef.current = pinnedCount;

        if (w.shotIndex === 2 && w.drawer.activeTabIdx !== lastTabIdxRef.current) {
          if (lastTabIdxRef.current !== -1) penAudio.playPaperRustle(0.9);
          lastTabIdxRef.current = w.drawer.activeTabIdx;
        }

        const verCount = w.blocks.filter((b) => b.skin === "verified").length;
        if (w.shotIndex === 3 && verCount > lastVerifiedCountRef.current) {
          penAudio.playGatePassTick();
        }
        lastVerifiedCountRef.current = verCount;

        // Shot 05/06 gate reject slam & restore pass tick + guarded Android haptics
        if (w.verifyGate.gateState !== lastGateStateRef.current) {
          if (w.verifyGate.gateState === "fail" && w.shotIndex === 4) {
            penAudio.playGateRejectSlam();
            triggerHapticPulse(12);
          } else if (w.verifyGate.gateState === "pass" && w.shotIndex === 5) {
            penAudio.playGatePassTick();
            triggerHapticPulse([10, 40, 14]);
          }
          lastGateStateRef.current = w.verifyGate.gateState;
        }

        // Shot 06 shutil.copy2() retrieval whoosh
        const copyActive = w.shotIndex === 5 && w.snapCopyTile.visible;
        if (copyActive && !lastCopyActiveRef.current) {
          penAudio.playCopyWhoosh();
        }
        lastCopyActiveRef.current = copyActive;
      } else {
        lastGateStateRef.current = "idle";
        lastCopyActiveRef.current = false;
      }
    }

    // Bidirectional Shot 06 HUD & DOM state sync + acceptance telemetry
    if (w.shotIndex === 5) {
      const beat = getRewindBeat(w.localProgress);
      updateShotSync({ shot06Restored: beat.restored });
      window.__APEX_REWIND_METRICS__ = {
        s: beat.s,
        rowIdx: beat.rowIdx,
        restored: beat.restored,
        bleed: beat.bleed,
        tear: beat.tear,
        retrieve: beat.retrieve,
        restoreBlocks: beat.restoreBlocks,
        nodeCount: w.blocks.length,
        apiSlipStatic:
          w.externalSlip.visible &&
          Math.abs(w.externalSlip.position[0] - 1.24) < 0.001,
      };
    } else if (w.shotIndex < 5) {
      updateShotSync({ shot06Restored: false });
    }

    // Measure projected screen width (px) of every visible Step Block for >= 120px Playwright gate
    const widths: number[] = [];
    if (w.active) {
      const candidates: (THREE.Group | null)[] = w.anatomy.active
        ? [anatomyGroupRef.current, ...blockGroupRefs.current]
        : blockGroupRefs.current;

      candidates.forEach((grp, idx) => {
        const isAnatomyCandidate = w.anatomy.active && idx === 0;
        const b = w.anatomy.active ? w.blocks[Math.max(0, idx - 1)] : w.blocks[idx];
        if (!grp || (!isAnatomyCandidate && !b?.visible)) return;
        grp.updateMatrixWorld(true);
        projBox.setFromObject(grp);
        if (projBox.isEmpty()) return;

        let minX = Infinity;
        let maxX = -Infinity;
        const { min, max } = projBox;
        for (let ix = 0; ix < 2; ix++) {
          const x = ix === 0 ? min.x : max.x;
          for (let iy = 0; iy < 2; iy++) {
            const y = iy === 0 ? min.y : max.y;
            for (let iz = 0; iz < 2; iz++) {
              const z = iz === 0 ? min.z : max.z;
              projVec.set(x, y, z).project(state.camera);
              const sx = (projVec.x * 0.5 + 0.5) * size.width;
              if (sx < minX) minX = sx;
              if (sx > maxX) maxX = sx;
            }
          }
        }
        if (Number.isFinite(minX) && Number.isFinite(maxX)) {
          widths.push(Math.round(maxX - minX));
        }
      });
    }

    window.__APEX_DIORAMA_METRICS__ = {
      active: w.active,
      shotIndex: w.shotIndex,
      localProgress: Number(w.localProgress.toFixed(4)),
      visibleLabels: w.visibleLabels,
      labelCount: w.visibleLabels.length,
      blockWidthsPx: widths,
      minBlockWidthPx: widths.length > 0 ? Math.min(...widths) : 0,
      anatomyActive: w.anatomy.active,
    };
  });

  if (!worldSnapshot.active) return null;

  const blockPositions = worldSnapshot.blocks.map((b) => b.position);
  const blockScaleMult = isPortrait ? 1.28 : 1;
  const blockScales = worldSnapshot.blocks.map((b) => b.scale * blockScaleMult);

  return (
    <group
      name="apex-diorama-world"
      rotation={[0, isPortrait ? -Math.PI / 2 : 0, 0]}
      scale={isPortrait ? 1.22 : 1}
    >
      {/* LAYER 1: PLAN SHEET (translucent tracing paper floating above DISK) */}
      {worldSnapshot.planSheet.visible && (
        <group position={[0, worldSnapshot.planSheet.y, -0.05]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.94, 1.84]} />
            <meshBasicMaterial
              color="#FAF7EE"
              transparent
              opacity={worldSnapshot.planSheet.opacity}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <group position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <PaperPlaneEdges
              width={2.94}
              height={1.84}
              color="#525760"
              opacity={Math.min(0.65, worldSnapshot.planSheet.opacity * 1.1)}
            />
          </group>

          {/* Bottom center "disk untouched" slip pinned cleanly onto PLAN SHEET */}
          {worldSnapshot.planSheet.showUntouchedNote && (
            <mesh
              position={[0.0, 0.01, 0.74]}
              rotation={[-Math.PI / 2, 0, isPortrait ? Math.PI / 2 - 0.02 : -0.02]}
            >
              <planeGeometry args={[0.74, 0.22]} />
              <meshBasicMaterial map={planNoteTex} toneMapped={false} />
            </mesh>
          )}
        </group>
      )}

      {/* Shot 02 Opening Beat: Block 1 vertical 4-layer Anatomy Explosion */}
      <AnatomyBlockBeat
        visible={worldSnapshot.anatomy.active}
        explode={worldSnapshot.anatomy.explode}
        labelOpacity={worldSnapshot.anatomy.labelOpacity}
        rotation={[0, isPortrait ? Math.PI / 2 : 0, 0]}
        groupRef={anatomyGroupRef}
      />

      {/* LAYER 2: HARNESS LANE Desk Mat & Station Signpost (cobalt APEX rails/signs) */}
      {worldSnapshot.lane.visible && (
        <group position={[0, 0.008, worldSnapshot.shotIndex === 3 ? -0.02 : 0.08]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[3.05, 0.56]} />
            <meshBasicMaterial color={SEMANTIC_TOKENS.cobalt.wash} transparent opacity={0.62} toneMapped={false} />
          </mesh>
          <group position={[0, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <PaperPlaneEdges width={3.05} height={0.56} color={SEMANTIC_TOKENS.cobalt.ink} opacity={0.65} />
          </group>

          {worldSnapshot.lane.activeStation === "SNAPSHOT" && (
            <group position={[-0.02, 0.26, 0.02]} rotation={[0, isPortrait ? Math.PI / 2 : 0, 0]}>
              <mesh position={[0, -0.14, 0]}>
                <cylinderGeometry args={[0.014, 0.014, 0.28, 8]} />
                <meshBasicMaterial color={SEMANTIC_TOKENS.cobalt.ink} toneMapped={false} />
              </mesh>
              <mesh position={[0, 0.03, 0]}>
                <boxGeometry args={[0.72, 0.21, 0.025]} />
                <meshBasicMaterial color="#F4F1EA" toneMapped={false} />
              </mesh>
              <mesh position={[0, 0.03, 0.015]}>
                <planeGeometry args={[0.7, 0.195]} />
                <meshBasicMaterial map={snapStationTex} toneMapped={false} />
              </mesh>
              <PaperBoxEdges width={0.72} height={0.21} depth={0.025} color={SEMANTIC_TOKENS.cobalt.ink} />
            </group>
          )}

          {worldSnapshot.lane.activeStation === "RUN" && (
            <group position={[-1.08, 0.24, 0.06]} rotation={[0, isPortrait ? Math.PI / 2 : 0, 0]}>
              <mesh position={[0, -0.14, 0]}>
                <cylinderGeometry args={[0.014, 0.014, 0.28, 8]} />
                <meshBasicMaterial color={SEMANTIC_TOKENS.cobalt.ink} toneMapped={false} />
              </mesh>
              <mesh position={[0, 0.03, 0]}>
                <boxGeometry args={[0.56, 0.2, 0.025]} />
                <meshBasicMaterial color="#F4F1EA" toneMapped={false} />
              </mesh>
              <mesh position={[0, 0.03, 0.015]}>
                <planeGeometry args={[0.54, 0.185]} />
                <meshBasicMaterial map={runStationTex} toneMapped={false} />
              </mesh>
              <PaperBoxEdges width={0.56} height={0.2} depth={0.025} color={SEMANTIC_TOKENS.cobalt.ink} />
            </group>
          )}

          {worldSnapshot.lane.activeStation === "RESTORE" && (
            <group position={[-0.96, 0.44, -0.06]} rotation={[0, isPortrait ? Math.PI / 2 : 0, 0]}>
              <mesh position={[0, -0.24, 0]}>
                <cylinderGeometry args={[0.014, 0.014, 0.48, 8]} />
                <meshBasicMaterial color={SEMANTIC_TOKENS.cobalt.ink} toneMapped={false} />
              </mesh>
              <mesh position={[0, 0.03, 0]}>
                <boxGeometry args={[0.66, 0.2, 0.025]} />
                <meshBasicMaterial color="#F4F1EA" toneMapped={false} />
              </mesh>
              <mesh position={[0, 0.03, 0.015]}>
                <planeGeometry args={[0.64, 0.185]} />
                <meshBasicMaterial map={restoreStationTex} toneMapped={false} />
              </mesh>
              <PaperBoxEdges width={0.66} height={0.2} depth={0.025} color={SEMANTIC_TOKENS.cobalt.ink} />
            </group>
          )}
        </group>
      )}

      {/* Unified Cobalt Harness Rig (Rails + Spool Anchor + Tether + APEX Nameplate + 4 Verbs) */}
      <HarnessRigAsset
        rigState={worldSnapshot.harnessRig}
        drawerPos={worldSnapshot.drawer.position}
        penPositionRef={penPositionRef}
        isPortrait={isPortrait}
      />

      {/* Verify Gate Arch spanning lane right end (upright camera-facing in portrait) */}
      {worldSnapshot.verifyGate.visible && (
        <VerifyGateAsset
          gateState={worldSnapshot.verifyGate.gateState}
          stampBounce={worldSnapshot.verifyGate.stampBounce}
          position={worldSnapshot.verifyGate.position}
          rotation={[0, isPortrait ? Math.PI / 2 - 0.22 : -0.4, 0]}
          scale={0.56}
        />
      )}

      {/* Dependency Cords connecting Block[i] -> Block[i+1] in topological order */}
      <DependencyCords
        cordsProgress={worldSnapshot.cordsProgress}
        blockPositions={blockPositions}
        blockScales={blockScales}
      />

      {/* Persistent Identity STEP BLOCKS (1..5) */}
      {STEP_BLOCKS.map((spec, idx) => {
        const b = worldSnapshot.blocks[idx];
        if (!b.visible) return null;
        return (
          <group
            key={spec.id}
            ref={(el) => {
              blockGroupRefs.current[idx] = el;
            }}
            position={b.position}
            scale={[b.scale * blockScaleMult, b.scale * b.foldY * blockScaleMult, b.scale * blockScaleMult]}
          >
            <StepBlockAsset
              spec={spec}
              skin={b.skin}
              runProgress={b.runProgress}
              restoreProgress={b.restoreProgress}
              cloudLift={b.cloudLift}
              violetCloud={worldSnapshot.shotIndex === 3}
              showSnapTag={b.showSnapTag}
              showModelBadge={b.showModelBadge}
              uprightPortrait={isPortrait}
              vfxBurst={b.vfxBurst}
            />
          </group>
        );
      })}

      {/* Flying SNAP 0N Manila Luggage Tag sliding from Block into Backups Drawer */}
      {worldSnapshot.flyingTag.visible && (
        <group
          position={worldSnapshot.flyingTag.position}
          rotation={[0.12, -0.2, worldSnapshot.flyingTag.rotationZ]}
        >
          <mesh>
            <boxGeometry args={[0.38, 0.02, 0.19]} />
            <meshBasicMaterial color="#EAE3D2" toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.38, 0.19]} />
            <meshBasicMaterial
              map={flyingTagTextures[worldSnapshot.flyingTag.label]}
              toneMapped={false}
            />
          </mesh>
          <PaperBoxEdges width={0.38} height={0.02} depth={0.19} color={SEMANTIC_TOKENS.amber.textSafe} />
        </group>
      )}

      {/* LAYER 3 (DISK): Backups Drawer `backups/harness_ts/` */}
      {worldSnapshot.drawer.visible && (
        <BackupsDrawerAsset
          activeTabIdx={worldSnapshot.drawer.activeTabIdx}
          copyExtract={worldSnapshot.drawer.copyExtract}
          position={worldSnapshot.drawer.position}
          rotation={[0, isPortrait ? Math.PI / 2 - 0.16 : 0.24, 0]}
          scale={worldSnapshot.shotIndex === 3 ? 0.54 : 0.68}
        />
      )}

      {/* Clean snapshot copy arcing from desk FILE TILE into `backups/harness_ts/` drawer */}
      {worldSnapshot.snapCopyTile.visible && (
        <group
          position={worldSnapshot.snapCopyTile.position}
          rotation={worldSnapshot.snapCopyTile.rotation}
          scale={worldSnapshot.snapCopyTile.scale}
        >
          <mesh>
            <boxGeometry args={[1.48, 0.04, 0.94]} />
            <meshBasicMaterial color="#F4F1EA" toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.024, 0]} rotation={[-Math.PI / 2, 0, isPortrait ? Math.PI / 2 : 0]}>
            <planeGeometry args={[1.44, 0.9]} />
            <meshBasicMaterial map={snapCopyTex} toneMapped={false} />
          </mesh>
          <PaperBoxEdges width={1.48} height={0.04} depth={0.94} color="#151B28" />
        </group>
      )}

      {/* LAYER 3 (DISK): Desk FILE TILE `src/calc.py` */}
      {worldSnapshot.fileTile.visible && (
        <FileTileAsset
          editProgress={worldSnapshot.fileTile.editProgress}
          failed={worldSnapshot.fileTile.failed}
          restored={worldSnapshot.fileTile.restored}
          position={worldSnapshot.fileTile.position}
          rotation={[0, isPortrait ? Math.PI / 2 : 0, 0]}
          scale={worldSnapshot.fileTile.scale}
        />
      )}

      {/* Shot 06 TEAR OUT: Falling failed `src/calc.py` detaching along deterministic spin */}
      {worldSnapshot.damagedTileDrop.visible && (
        <group
          name="diorama-falling-scrap"
          position={worldSnapshot.damagedTileDrop.position}
          rotation={worldSnapshot.damagedTileDrop.rotation}
          scale={worldSnapshot.damagedTileDrop.scale}
        >
          <FileTileAsset editProgress={1} failed restored={false} />
        </group>
      )}

      {/* Shot 06 RETRIEVE: Dashed arc trail + `shutil.copy2()` label */}
      {worldSnapshot.copyArcBadge.visible && (
        <group>
          <CopyArcTrailVfx
            progress={worldSnapshot.copyArcBadge.progress}
            start={[-0.98, 0.3, 0.62]}
            end={[0.42, 0.22, 0.68]}
            peakHeight={0.46}
            color={SEMANTIC_TOKENS.cobalt.ink}
          />
          <group
            position={worldSnapshot.copyArcBadge.position}
            rotation={[0, isPortrait ? Math.PI / 2 : 0, 0]}
          >
            <mesh>
              <boxGeometry args={[0.78, 0.2, 0.022]} />
              <meshBasicMaterial color="#F4F1EA" toneMapped={false} />
            </mesh>
            <mesh position={[0, 0, 0.013]}>
              <planeGeometry args={[0.76, 0.185]} />
              <meshBasicMaterial map={copyArcBadgeTex} toneMapped={false} />
            </mesh>
            <PaperBoxEdges width={0.78} height={0.2} depth={0.022} color={SEMANTIC_TOKENS.cobalt.ink} />
          </group>
        </group>
      )}

      {/* Desk Edge: Untouched External API Slip ("NOT SNAPSHOTTED") across Shots 05 & 06 */}
      {worldSnapshot.externalSlip.visible && (
        <group
          position={worldSnapshot.externalSlip.position}
          rotation={[0, isPortrait ? Math.PI / 2 - 0.14 : -0.14, 0]}
        >
          {!getPerfFlags().off.shadows && (
            <mesh position={[0.03, 0.004, 0.03]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.76, 0.39]} />
              <meshBasicMaterial color="#CFC7B4" transparent opacity={0.52} toneMapped={false} />
            </mesh>
          )}
          <mesh position={[0, 0.014, 0]}>
            <boxGeometry args={[0.72, 0.022, 0.35]} />
            <meshBasicMaterial color="#EBE5D5" toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.027, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.7, 0.335]} />
            <meshBasicMaterial map={externalSlipTex} toneMapped={false} />
          </mesh>
          <PaperBoxEdges width={0.72} height={0.022} depth={0.35} color="#525760" />
        </group>
      )}
    </group>
  );
}
