"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { SEMANTIC_TOKENS } from "../../lib/tokens";
import { buildCobaltHarnessTagTexture } from "../../lib/dioramaMaterials";
import { HARNESS_VERBS, HarnessRigState } from "../../lib/dioramaWorld";
import { PaperBoxEdges } from "./PaperPrimitives";

export interface HarnessRigAssetProps {
  rigState: HarnessRigState;
  drawerPos: [number, number, number];
  /** Live pen collar world position (relative to desk origin) */
  penPositionRef: React.RefObject<THREE.Group | null>;
  isPortrait?: boolean;
}

const TETHER_SEGMENTS = 10; // <= 12 control points, pure function of progress, zero allocations
const VERB_X_SLOTS = [-0.90, -0.32, 0.26, 0.82] as const;

/**
 * Reusable Cobalt Harness Rig assembling around the desk in Shot 02 WRAP BEAT:
 * - Parallel cobalt rails along front/back of desk lane
 * - Rotary Snapshot Anchor & Spool at the backups drawer left corner
 * - Cobalt "APEX" nameplate & "harness" tag + 4 cobalt verbs (plan / snapshot / verify / restore)
 * - 10-point ribbon tether clipped onto the AI agent pen (slack in 03-04, TAUT climbing rope in 05, reeling in 06)
 * Keeps total overhead <= +14 meshes and 1 dynamic ribbon draw call.
 */
export function HarnessRigAsset({
  rigState,
  drawerPos,
  penPositionRef,
  isPortrait = false,
}: HarnessRigAssetProps) {
  const apexPlateTex = useMemo(() => buildCobaltHarnessTagTexture("APEX", "plate"), []);
  const harnessTagTex = useMemo(() => buildCobaltHarnessTagTexture("harness", "tag"), []);
  const verbTextures = useMemo(
    () => HARNESS_VERBS.map((v) => buildCobaltHarnessTagTexture(v, "verb")),
    []
  );

  useEffect(() => () => apexPlateTex.dispose(), [apexPlateTex]);
  useEffect(() => () => harnessTagTex.dispose(), [harnessTagTex]);
  useEffect(() => {
    return () => verbTextures.forEach((t) => t.dispose());
  }, [verbTextures]);

  const tetherMeshRef = useRef<THREE.Mesh>(null);
  const rigGroupRef = useRef<THREE.Group>(null);
  const scratchPenLocal = useMemo(() => new THREE.Vector3(), []);

  // Preallocated 10-segment triangle-strip ribbon for the cobalt safety tether (guaranteed crisp thickness on ANGLE)
  const tetherGeo = useMemo(() => {
    const vertCount = (TETHER_SEGMENTS + 1) * 2;
    const arr = new Float32Array(vertCount * 3);
    const indices: number[] = [];
    for (let i = 0; i < TETHER_SEGMENTS; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(arr, 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", attr);
    g.setIndex(indices);
    return g;
  }, []);

  useEffect(() => () => tetherGeo.dispose(), [tetherGeo]);

  const anchorWorld: [number, number, number] = [
    drawerPos[0] + 0.56,
    0.34,
    drawerPos[2] - 0.16,
  ];

  useFrame(() => {
    const mesh = tetherMeshRef.current;
    if (!rigState.visible || !rigState.tetherClipped || !mesh) return;
    const attr = mesh.geometry.getAttribute("position") as THREE.BufferAttribute | undefined;
    if (!attr) return;
    const penGrp = penPositionRef.current;
    let px = 0.45;
    let py = 0.28;
    let pz = 0.65;
    if (penGrp && rigGroupRef.current) {
      penGrp.getWorldPosition(scratchPenLocal);
      rigGroupRef.current.worldToLocal(scratchPenLocal);
      px = scratchPenLocal.x - 0.02;
      py = Math.max(0.18, scratchPenLocal.y + 0.04);
      pz = scratchPenLocal.z;
    } else if (penGrp) {
      px = penGrp.position.x - 0.02;
      py = Math.max(0.18, penGrp.position.y + 0.04);
      pz = penGrp.position.z;
    }

    // Retract target back toward drawer spool during Shot 06 spoolWind
    const wind = rigState.spoolWind;
    const ex = anchorWorld[0] + (px - anchorWorld[0]) * (1 - wind * 0.92);
    const ey = anchorWorld[1] + (py - anchorWorld[1]) * (1 - wind * 0.92);
    const ez = anchorWorld[2] + (pz - anchorWorld[2]) * (1 - wind * 0.92);

    // Pure-progress catenary droop: slack (tetherTaut=0.25) sags toward desk; TAUT (1.0) pulls dead straight!
    const sagAmt = (1 - rigState.tetherTaut) * 0.22 * (1 - wind * 0.85);
    const halfWidth = rigState.tetherTaut > 0.85 ? 0.011 : 0.009;

    const arr = attr.array as Float32Array;
    for (let i = 0; i <= TETHER_SEGMENTS; i++) {
      const t = i / TETHER_SEGMENTS;
      const cx = anchorWorld[0] + (ex - anchorWorld[0]) * t;
      const cy =
        anchorWorld[1] +
        (ey - anchorWorld[1]) * t -
        Math.sin(t * Math.PI) * sagAmt;
      const cz =
        anchorWorld[2] +
        (ez - anchorWorld[2]) * t +
        Math.sin(t * Math.PI) * sagAmt * 0.45;

      const idx0 = i * 6;
      arr[idx0] = cx;
      arr[idx0 + 1] = cy + halfWidth * 0.4;
      arr[idx0 + 2] = cz - halfWidth;

      arr[idx0 + 3] = cx;
      arr[idx0 + 4] = cy - halfWidth * 0.4;
      arr[idx0 + 5] = cz + halfWidth;
    }
    attr.needsUpdate = true;
  });

  if (!rigState.visible) return null;

  const a = rigState.assemble;
  const railSpanX = 3.06 * Math.max(0.08, a);

  return (
    <group ref={rigGroupRef} name="apex-cobalt-harness-rig">
      {/* 1. Parallel Cobalt Rig Rails enclosing HARNESS LANE */}
      <group position={[0, 0.025, 0.36]}>
        <mesh>
          <boxGeometry args={[railSpanX, 0.026, 0.045]} />
          <meshBasicMaterial color={SEMANTIC_TOKENS.cobalt.ink} toneMapped={false} />
        </mesh>
        {/* "APEX" Cobalt Rig Nameplate mounted cleanly toward viewer */}
        {a > 0.65 && (
          <group
            position={[-0.78, 0.06, 0.03]}
            rotation={[isPortrait ? 0 : -0.35, isPortrait ? Math.PI / 2 : 0, 0]}
          >
            <mesh>
              <boxGeometry args={[0.38, 0.12, 0.018]} />
              <meshBasicMaterial color={SEMANTIC_TOKENS.cobalt.ink} toneMapped={false} />
            </mesh>
            <mesh position={[0, 0, 0.011]}>
              <planeGeometry args={[0.36, 0.105]} />
              <meshBasicMaterial map={apexPlateTex} toneMapped={false} />
            </mesh>
          </group>
        )}
      </group>

      <group position={[0, 0.025, -0.22]}>
        <mesh>
          <boxGeometry args={[railSpanX, 0.026, 0.045]} />
          <meshBasicMaterial color={SEMANTIC_TOKENS.cobalt.ink} toneMapped={false} />
        </mesh>
      </group>

      {/* 2. Rotary Snapshot Anchor & Spool docked at Backups Drawer right corner */}
      <group position={anchorWorld}>
        {/* Anchor bracket post */}
        <mesh position={[0, -0.14, 0]}>
          <cylinderGeometry args={[0.028, 0.036, 0.28, 10]} />
          <meshBasicMaterial color={SEMANTIC_TOKENS.cobalt.ink} toneMapped={false} />
        </mesh>
        {/* Rotating Cobalt Tether Spool */}
        <group rotation={[0, 0, rigState.spoolWind * Math.PI * 4]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.078, 0.078, 0.06, 14]} />
            <meshBasicMaterial color={SEMANTIC_TOKENS.cobalt.wash} toneMapped={false} />
          </mesh>
          <PaperBoxEdges width={0.14} height={0.14} depth={0.065} color={SEMANTIC_TOKENS.cobalt.ink} />
        </group>
      </group>

      {/* 3. Cobalt Safety Tether Rope clipped onto Pen Collar */}
      {rigState.tetherClipped && (
        <mesh ref={tetherMeshRef} geometry={tetherGeo} frustumCulled={false}>
          <meshBasicMaterial
            color={SEMANTIC_TOKENS.cobalt.ink}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      )}

      {/* 4. Shot 02 Definition Labels: "harness" on Rig + 4 Cobalt Verbs (counter-rotated horizontal in portrait) */}
      {rigState.showHarnessTag && (
        <group
          position={[-0.08, 0.74, 0.42]}
          rotation={[isPortrait ? 0 : -0.42, isPortrait ? Math.PI / 2 : 0, 0]}
        >
          <mesh>
            <boxGeometry args={[0.42, 0.14, 0.016]} />
            <meshBasicMaterial color={SEMANTIC_TOKENS.cobalt.wash} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0, 0.01]}>
            <planeGeometry args={[0.4, 0.125]} />
            <meshBasicMaterial map={harnessTagTex} toneMapped={false} />
          </mesh>
          <PaperBoxEdges width={0.42} height={0.14} depth={0.016} color={SEMANTIC_TOKENS.cobalt.ink} />
        </group>
      )}

      {rigState.showWrapVerbs && (
        <group position={[0.14, 0.16, 0.96]} rotation={[0, isPortrait ? Math.PI / 2 : 0, 0]}>
          {HARNESS_VERBS.map((verb, i) => (
            <group
              key={verb}
              position={[isPortrait ? 0 : VERB_X_SLOTS[i], 0.04, isPortrait ? VERB_X_SLOTS[i] * 0.68 : 0]}
              rotation={[-0.68, 0, 0]}
            >
              <mesh position={[0, 0, 0.008]}>
                <planeGeometry args={[0.36, 0.115]} />
                <meshBasicMaterial map={verbTextures[i]} toneMapped={false} />
              </mesh>
            </group>
          ))}
        </group>
      )}
    </group>
  );
}
