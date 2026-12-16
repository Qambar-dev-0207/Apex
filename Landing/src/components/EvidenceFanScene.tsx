"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { EVIDENCE_ITEMS } from "../lib/evidence";
import { loadPrebakedSheet } from "../lib/bakedTextureLoader";
import { getMotionMode, useMotionMode } from "../lib/motionMode";
import { createInkNotebookMaterial } from "../lib/inkShaderMaterial";
import { bakeEvidenceSheetInk } from "../lib/inkSheetBakers";
import { BakedSheetResult, inkVramTracker } from "../lib/inkPipeline";
import { RectBox } from "../lib/sheetTemplate";
import { getEffectiveProgress, scrollStore } from "../lib/scrollStore";
import { clamp01, getShotState, lerpNum } from "../lib/shots";
import { getShotSyncState, updateShotSync } from "../lib/shotSyncStore";
import { createWobblyInkMaterial } from "../lib/sketchMaterials";

const FAN_SHEET_W = 2.74;
const FAN_SHEET_D = 1.84;

export interface EvidenceDebugMetrics {
  activeIndex: number;
  inkRatios: { id: string; full: number; headerStrip: number }[];
  overlapViolations: number;
  maxBakeMs: number;
  vramMB: number;
  baked: boolean;
}

declare global {
  interface Window {
    __APEX_EVIDENCE_METRICS__?: EvidenceDebugMetrics;
    __APEX_INK_LAYOUTS__?: Record<
      string,
      {
        protectedRects: RectBox[];
        stainRects: RectBox[];
        overlapViolations: number;
        inkCoverageRatio: number;
        bakeMs: number;
        vramBytes: number;
        fallbackUsed: boolean;
      }
    >;
  }
}

export default function EvidenceFanScene({ enabled }: { enabled: boolean }) {
  const { isPortrait, calmMotion } = useMotionMode();
  const groupRef = useRef<THREE.Group>(null);
  const lastProgRef = useRef(-1);
  const sheetRefs = useRef<(THREE.Group | null)[]>([]);
  const topMatRefs = useRef<THREE.ShaderMaterial[]>([]);
  const elevSmoothRef = useRef<number[]>([1, 0, 0, 0, 0]);
  const sharedAlphaRef = useRef<{ value: number }>({ value: 0 });
  const bakeStateRef = useRef<"idle" | "baking" | "ready">("idle");
  const bakeGenRef = useRef(0);
  const bakedResultsRef = useRef<BakedSheetResult[]>([]);

  const backingGeo = useMemo(() => new THREE.BoxGeometry(FAN_SHEET_W, 0.016, FAN_SHEET_D), []);
  const backingEdgesGeo = useMemo(() => new THREE.EdgesGeometry(backingGeo), [backingGeo]);
  const topFaceGeo = useMemo(() => new THREE.PlaneGeometry(FAN_SHEET_W, FAN_SHEET_D), []);

  useEffect(() => {
    const grp = groupRef.current;
    if (!grp || typeof document === "undefined") return;

    const sharedAlpha = sharedAlphaRef.current;
    const edgeMat = createWobblyInkMaterial("#1B2436", 0.9);
    const backingMat = new THREE.MeshBasicMaterial({
      color: "#EAE5DA",
      transparent: true,
      opacity: 1,
    });

    const topMats: THREE.ShaderMaterial[] = [];
    EVIDENCE_ITEMS.forEach((_, idx) => {
      const sheetGrp = sheetRefs.current[idx];
      if (!sheetGrp) return;
      const topMat = createInkNotebookMaterial({
        sharedAlphaUniform: sharedAlpha,
        ruledPaper: true,
        punchedMargin: true,
        topFaceNormal: [0, 0, 1],
      });
      topMats.push(topMat);

      const backMesh = sheetGrp.children[0] as THREE.Mesh | undefined;
      const edgeLine = sheetGrp.children[1] as THREE.LineSegments | undefined;
      const topMesh = sheetGrp.children[2] as THREE.Mesh | undefined;
      if (backMesh) backMesh.material = backingMat;
      if (edgeLine) edgeLine.material = edgeMat;
      if (topMesh) topMesh.material = topMat;
    });
    topMatRefs.current = topMats;

    const triggerInitialIfNear = () => {
      const idx = getShotState(getEffectiveProgress()).activeIndex;
      if (Math.abs(idx - 6) <= 1 && bakeStateRef.current === "idle") {
        // Initial preload if opening directly near Shot 07
        void runBakeCycle();
      }
    };

    const runBakeCycle = async () => {
      if (bakeStateRef.current !== "idle") return;
      bakeStateRef.current = "baking";
      const myGen = ++bakeGenRef.current;
      const results: BakedSheetResult[] = [];
      let maxBakeMs = 0;
      let totalViolations = 0;

      for (let i = 0; i < EVIDENCE_ITEMS.length; i++) {
        const item = EVIDENCE_ITEMS[i];
        const mm = getMotionMode();
        const usePrebaked = mm.isPortrait || mm.isTouch;
        const res =
          (usePrebaked ? await loadPrebakedSheet(`shot07-${item.id}`) : null) ??
          (await bakeEvidenceSheetInk(item, { drawPenMarks: true }));
        if (bakeGenRef.current !== myGen) {
          // Disposed mid-bake when user jumped far away
          res.inkTexture.dispose();
          res.stainTexture.dispose();
          return;
        }
        results.push(res);
        maxBakeMs = Math.max(maxBakeMs, res.bakeMs);
        totalViolations += res.overlapViolations;
        inkVramTracker.set(`shot07-${item.id}`, res.vramBytes);

        const mat = topMatRefs.current[i];
        if (mat) {
          mat.uniforms.uInkTex.value = res.inkTexture;
          mat.uniforms.uStainTex.value = res.stainTexture;
          mat.uniforms.uHasInk.value = 1.0;
          mat.uniforms.uHasStain.value = 1.0;
        }

        if (typeof window !== "undefined") {
          window.__APEX_INK_LAYOUTS__ = window.__APEX_INK_LAYOUTS__ ?? {};
          window.__APEX_INK_LAYOUTS__[`shot07-${item.id}`] = {
            protectedRects: res.protectedRects,
            stainRects: res.stainRects,
            overlapViolations: res.overlapViolations,
            inkCoverageRatio: res.inkCoverageRatio,
            bakeMs: res.bakeMs,
            vramBytes: res.vramBytes,
            fallbackUsed: res.fallbackUsed,
          };
        }
      }

      bakedResultsRef.current = results;
      bakeStateRef.current = "ready";
      if (typeof window !== "undefined") {
        window.__APEX_EVIDENCE_METRICS__ = {
          activeIndex: getShotState(getEffectiveProgress()).activeIndex === 6 ? 0 : 0,
          inkRatios: results.map((r, i) => ({
            id: EVIDENCE_ITEMS[i].id,
            full: r.inkCoverageRatio,
            headerStrip: r.inkCoverageRatio,
          })),
          overlapViolations: totalViolations,
          maxBakeMs: Number(maxBakeMs.toFixed(2)),
          vramMB: inkVramTracker.getTotalMB(),
          baked: true,
        };
      }
    };

    (grp as unknown as { __runBakeCycle?: () => void }).__runBakeCycle = () => {
      void runBakeCycle();
    };
    triggerInitialIfNear();

    const genRef = bakeGenRef;
    return () => {
      bakeStateRef.current = "idle";
      genRef.current++;
      bakedResultsRef.current.forEach((r) => {
        r.inkTexture.dispose();
        r.stainTexture.dispose();
      });
      bakedResultsRef.current = [];
      EVIDENCE_ITEMS.forEach((it) => inkVramTracker.remove(`shot07-${it.id}`));
      topMats.forEach((m) => m.dispose());
      edgeMat.dispose();
      backingMat.dispose();
      backingGeo.dispose();
      backingEdgesGeo.dispose();
      topFaceGeo.dispose();
    };
  }, [backingGeo, backingEdgesGeo, topFaceGeo]);

  useFrame((state, delta) => {
    const grp = groupRef.current;
    if (!grp) return;

    const p = getEffectiveProgress();
    const s = getShotState(p);
    const { activeIndex, localProgress } = s;

    // 1-shot-ahead lazy baking & far-texture disposal (<= 40 MB VRAM budget)
    const withinOneShot = Math.abs(activeIndex - 6) <= 1;
    if (enabled && withinOneShot && bakeStateRef.current === "idle") {
      const fn = (grp as unknown as { __runBakeCycle?: () => void }).__runBakeCycle;
      if (fn) fn();
    } else if (!withinOneShot && bakeStateRef.current === "ready") {
      bakeStateRef.current = "idle";
      bakeGenRef.current++;
      bakedResultsRef.current.forEach((r) => {
        r.inkTexture.dispose();
        r.stainTexture.dispose();
      });
      bakedResultsRef.current = [];
      topMatRefs.current.forEach((mat) => {
        mat.uniforms.uInkTex.value = null;
        mat.uniforms.uStainTex.value = null;
        mat.uniforms.uHasInk.value = 0.0;
        mat.uniforms.uHasStain.value = 0.0;
      });
      EVIDENCE_ITEMS.forEach((it) => inkVramTracker.remove(`shot07-${it.id}`));
    }

    if (!enabled) {
      grp.visible = false;
      return;
    }

    let groupAlpha = 0;
    if (activeIndex === 6) {
      groupAlpha = clamp01(localProgress * 5.0);
    } else if (activeIndex === 7) {
      groupAlpha = clamp01(1 - localProgress * 4.5);
    }

    grp.visible = groupAlpha > 0.01;
    if (!grp.visible) return;

    sharedAlphaRef.current.value = groupAlpha;
    const stepTime =
      scrollStore.debugOverride !== null
        ? Math.floor(p * 240) / 8
        : Math.floor(state.clock.elapsedTime * 8) / 8;

    const evidenceProg = activeIndex === 6 ? localProgress : 1;
    if (lastProgRef.current >= 0 && Math.abs(p - lastProgRef.current) > 0.004) {
      updateShotSync({ evidenceManualIdx: null });
    }
    lastProgRef.current = p;

    const scrollTargetIdx = Math.min(
      EVIDENCE_ITEMS.length - 1,
      Math.floor(evidenceProg * EVIDENCE_ITEMS.length)
    );
    const manualIdx = getShotSyncState().evidenceManualIdx;
    const targetActiveIdx = manualIdx !== null ? manualIdx : scrollTargetIdx;
    updateShotSync({ activeEvidenceIdx: targetActiveIdx });

    if (typeof window !== "undefined" && window.__APEX_EVIDENCE_METRICS__) {
      window.__APEX_EVIDENCE_METRICS__.activeIndex = targetActiveIdx;
      window.__APEX_EVIDENCE_METRICS__.vramMB = inkVramTracker.getTotalMB();
    }

    const dt = Math.min(delta, 0.05);
    const fanOpen =
      activeIndex === 6 ? clamp01(evidenceProg * 3.5) : 1 - clamp01(localProgress * 3.0);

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

      // Scroll-driven ink stain growth (~300ms scroll-clock window when each sheet becomes active)
      const topMat = topMatRefs.current[idx];
      if (topMat) {
        const winStart = idx * 0.18;
        const stainGrow = calmMotion
          ? 1.0
          : activeIndex > 6
          ? 1.0
          : clamp01((evidenceProg - winStart) / 0.06);
        topMat.uniforms.uStainReveal.value = stainGrow;
      }

      const isCurrent = idx === targetActiveIdx;
      if (scrollStore.debugOverride !== null || calmMotion) {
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

      const offset = idx - 2;
      const baseX = offset * 0.08 * fanOpen;
      const baseZ = offset * (isPortrait ? 0.25 : 0.38) * fanOpen;
      const baseY = idx * 0.022;

      card.position.set(
        lerpNum(baseX, offset * 0.03, e),
        baseY + e * (isPortrait ? 0.34 : 0.56),
        lerpNum(baseZ, isPortrait ? 0.06 : 0.14, e)
      );
      card.rotation.set(e * (isPortrait ? 0.28 : 0.34), -offset * 0.032 * fanOpen * (1 - e * 0.8), 0);
    });
  });

  return (
    <group ref={groupRef} visible={false} scale={isPortrait ? 0.86 : 1} data-shot07-fan="true">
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
