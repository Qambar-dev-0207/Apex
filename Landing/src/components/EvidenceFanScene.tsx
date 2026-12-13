"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { EVIDENCE_ITEMS } from "../lib/evidence";
import {
  buildEvidenceSheetTexture,
  createGroupDocumentSheetMaterial,
  measureCanvasInkRatio,
} from "../lib/noteSheetRenderer";
import { getEffectiveProgress, scrollStore } from "../lib/scrollStore";
import { clamp01, getShotState, lerpNum } from "../lib/shots";
import { updateShotSync } from "../lib/shotSyncStore";
import { createWobblyInkMaterial } from "../lib/sketchMaterials";

const FAN_SHEET_W = 2.74;
const FAN_SHEET_D = 1.84;

export interface EvidenceDebugMetrics {
  activeIndex: number;
  inkRatios: { id: string; full: number; headerStrip: number }[];
}

export default function EvidenceFanScene({ enabled }: { enabled: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const sheetRefs = useRef<(THREE.Group | null)[]>([]);
  const elevSmoothRef = useRef<number[]>([1, 0, 0, 0, 0]);
  const sharedAlphaRef = useRef<{ value: number }>({ value: 0 });

  const backingGeo = useMemo(() => new THREE.BoxGeometry(FAN_SHEET_W, 0.016, FAN_SHEET_D), []);
  const backingEdgesGeo = useMemo(() => new THREE.EdgesGeometry(backingGeo), [backingGeo]);
  const topFaceGeo = useMemo(() => new THREE.PlaneGeometry(FAN_SHEET_W, FAN_SHEET_D), []);

  useEffect(() => {
    const grp = groupRef.current;
    if (!grp || typeof document === "undefined") return;

    const sharedAlpha = sharedAlphaRef.current;
    const edgeMat = createWobblyInkMaterial("#111111", 0.9);
    const backingMat = new THREE.MeshBasicMaterial({
      color: "#EAE5DA",
      transparent: true,
      opacity: 1,
    });

    const createdTextures: THREE.Texture[] = [];
    const createdMats: THREE.Material[] = [edgeMat, backingMat];
    const inkRatios: { id: string; full: number; headerStrip: number }[] = [];

    EVIDENCE_ITEMS.forEach((item, idx) => {
      const sheetGrp = sheetRefs.current[idx];
      if (!sheetGrp) return;
      // Static black-ink check/underline/circle marks drawn on sheets (red never used in Shot 07)
      // TODO(pen-engine): replace static mark draw with animated pen-all ribbon stroke when merged
      const { texture, canvas } = buildEvidenceSheetTexture(item, { drawPenMarks: true });
      const topMat = createGroupDocumentSheetMaterial(texture, sharedAlpha);
      createdTextures.push(texture);
      createdMats.push(topMat);

      const fullInk = measureCanvasInkRatio(canvas);
      const stripInk = measureCanvasInkRatio(canvas, { x: 0, y: 0, w: canvas.width, h: 215 });
      inkRatios.push({
        id: item.id,
        full: Number(fullInk.toFixed(4)),
        headerStrip: Number(stripInk.toFixed(4)),
      });

      const backMesh = sheetGrp.children[0] as THREE.Mesh | undefined;
      const edgeLine = sheetGrp.children[1] as THREE.LineSegments | undefined;
      const topMesh = sheetGrp.children[2] as THREE.Mesh | undefined;
      if (backMesh) backMesh.material = backingMat;
      if (edgeLine) edgeLine.material = edgeMat;
      if (topMesh) topMesh.material = topMat;
    });

    const win = window as unknown as { __APEX_EVIDENCE_METRICS__?: EvidenceDebugMetrics };
    win.__APEX_EVIDENCE_METRICS__ = {
      activeIndex: 0,
      inkRatios,
    };

    return () => {
      createdTextures.forEach((t) => t.dispose());
      createdMats.forEach((m) => m.dispose());
      backingGeo.dispose();
      backingEdgesGeo.dispose();
      topFaceGeo.dispose();
    };
  }, [backingGeo, backingEdgesGeo, topFaceGeo]);

  useFrame((state, delta) => {
    const grp = groupRef.current;
    if (!grp) return;

    if (!enabled) {
      grp.visible = false;
      return;
    }

    const p = getEffectiveProgress();
    const s = getShotState(p);
    const { activeIndex, localProgress } = s;

    // Visible primarily across Shot 07 (fade smoothly in at tail of 06 and out at start of 08 via ONE shared uniform)
    let groupAlpha = 0;
    if (activeIndex === 6) {
      groupAlpha = clamp01(localProgress * 5.0);
    } else if (activeIndex === 7) {
      groupAlpha = clamp01(1 - localProgress * 4.5);
    }

    grp.visible = groupAlpha > 0.01;
    if (!grp.visible) return;

    // Shared uniform fade across the entire overlapping sheet group (never per-sheet alpha)
    sharedAlphaRef.current.value = groupAlpha;
    const stepTime = Math.floor(state.clock.elapsedTime * 8) / 8;

    const evidenceProg = activeIndex === 6 ? localProgress : 1;
    const targetActiveIdx = Math.min(
      EVIDENCE_ITEMS.length - 1,
      Math.floor(evidenceProg * EVIDENCE_ITEMS.length)
    );
    updateShotSync({ activeEvidenceIdx: targetActiveIdx });

    if (typeof window !== "undefined") {
      const win = window as unknown as { __APEX_EVIDENCE_METRICS__?: EvidenceDebugMetrics };
      if (win.__APEX_EVIDENCE_METRICS__) {
        win.__APEX_EVIDENCE_METRICS__.activeIndex = targetActiveIdx;
      }
    }

    const dt = Math.min(delta, 0.05);
    const fanOpen =
      activeIndex === 6 ? clamp01(evidenceProg * 3.5) : 1 - clamp01(localProgress * 3.0);

    // Cascade sheets along Z (depth) + tight X stagger so total bounding box stays < 3.2 world units wide
    // (>= 72px clear of right rail) while exposing every sheet's top EVAL + Figure strip cleanly.
    EVIDENCE_ITEMS.forEach((_, idx) => {
      const card = sheetRefs.current[idx];
      if (!card) return;

      const backMesh = card.children[0] as THREE.Mesh | undefined;
      const edgeLine = card.children[1] as THREE.LineSegments | undefined;
      if (backMesh && backMesh.material instanceof THREE.MeshBasicMaterial) {
        backMesh.material.opacity = groupAlpha;
      }
      if (edgeLine && edgeLine.material instanceof THREE.ShaderMaterial) {
        edgeLine.material.uniforms.uOpacity.value = 0.9 * groupAlpha;
        edgeLine.material.uniforms.uStepTime.value = stepTime;
      }

      const isCurrent = idx === targetActiveIdx;
      if (scrollStore.debugOverride !== null) {
        elevSmoothRef.current[idx] = isCurrent ? 1 : 0;
      } else {
        elevSmoothRef.current[idx] = THREE.MathUtils.damp(
          elevSmoothRef.current[idx],
          isCurrent ? 1 : 0,
          12,
          dt
        );
      }
      const e = elevSmoothRef.current[idx];

      const offset = idx - 2; // -2, -1, 0, +1, +2
      const baseX = offset * 0.08 * fanOpen;
      const baseZ = offset * 0.38 * fanOpen;
      const baseY = idx * 0.022;

      // Active sheet elevates upward cleanly and tilts toward the camera so its full detail & caveats are readable
      card.position.set(
        lerpNum(baseX, offset * 0.03, e),
        baseY + e * 0.56,
        lerpNum(baseZ, 0.14, e)
      );
      card.rotation.set(e * 0.34, -offset * 0.032 * fanOpen * (1 - e * 0.8), 0);
    });
  });

  return (
    <group ref={groupRef} visible={false} data-shot07-fan="true">
      {EVIDENCE_ITEMS.map((item, idx) => (
        <group
          key={item.id}
          ref={(el) => {
            sheetRefs.current[idx] = el;
          }}
        >
          <mesh geometry={backingGeo} />
          <lineSegments geometry={backingEdgesGeo} />
          <mesh
            geometry={topFaceGeo}
            position={[0, 0.0095, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          />
        </group>
      ))}
    </group>
  );
}
