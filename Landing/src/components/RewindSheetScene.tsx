"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { getEffectiveProgress } from "../lib/scrollStore";
import { clamp01, getShotState, lerpNum } from "../lib/shots";
import { updateShotSync } from "../lib/shotSyncStore";
import {
  REWIND_FAIL_NODE_INDEX,
  REWIND_NODE_LABELS,
  REWIND_TABS,
  REWIND_TARGET_TAB,
  SCRAP_SEEDS,
  getRewindBeat,
} from "../lib/rewind";
import {
  bakeArcBadgeInkSheet,
  bakeCleanSnap03InkSheet,
  bakeExternalApiInkSheet,
  bakeTabInkSheet,
  bakeTornScrapInkSheet,
} from "../lib/inkSheetBakers";
import { BakedSheetResult, inkVramTracker } from "../lib/inkPipeline";
import { createInkNotebookMaterial } from "../lib/inkShaderMaterial";
import { createDamagedTearSheetMaterial } from "../lib/rewindMaterials";
import { createSketchNodeMaterial, createWobblyInkMaterial } from "../lib/sketchMaterials";

const NODE_X = [-1.05, -0.52, 0.0, 0.52, 1.05] as const;

declare global {
  interface Window {
    __APEX_REWIND_METRICS__?: {
      s: number;
      rowIdx: number;
      restored: boolean;
      bleed: number;
      tear: number;
      retrieve: number;
      restoreBlocks: number;
      nodeCount: number;
      apiSlipStatic: boolean;
    };
  }
}

export function RewindSheetScene({ enabled }: { enabled: boolean }) {
  const rootRef = useRef<THREE.Group>(null);
  const stackRef = useRef<THREE.Group>(null);
  const damagedSheetGroupRef = useRef<THREE.Group>(null);
  const damagedMeshRef = useRef<THREE.Mesh>(null);
  const damagedOutlineRef = useRef<THREE.LineSegments>(null);
  const brokenBlockGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const brokenBlockMeshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const scrapRefs = useRef<(THREE.Group | null)[]>([]);

  const copySheetGroupRef = useRef<THREE.Group>(null);
  const copyMeshRef = useRef<THREE.Mesh>(null);
  const arcLineRef = useRef<THREE.LineSegments>(null);
  const arcBadgeRef = useRef<THREE.Group>(null);

  const restoredBlockGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const restoredBlockMeshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const ghostMeshRef = useRef<THREE.Mesh>(null);
  const tickLineRef = useRef<THREE.LineSegments>(null);

  // Geometries (static, disposed cleanly on unmount)
  const {
    sheetGeo,
    sheetEdgesGeo,
    tabGeo,
    nodeGeo,
    nodeEdgesGeo,
    scrapGeo,
    apiSlipGeo,
    badgeGeo,
    arcGeo,
    tickGeo,
    arcPointCount,
  } = useMemo(() => {
    const sg = new THREE.BoxGeometry(3.2, 0.022, 2.15, 6, 1, 4);
    const seg = new THREE.EdgesGeometry(sg);
    const tg = new THREE.BoxGeometry(0.28, 0.018, 0.21);
    const ng = new THREE.BoxGeometry(0.3, 0.24, 0.3, 2, 2, 2);
    const neg = new THREE.EdgesGeometry(ng);
    const scg = new THREE.BoxGeometry(0.62, 0.01, 0.28);
    const asg = new THREE.BoxGeometry(0.76, 0.014, 0.35);
    const bg = new THREE.BoxGeometry(0.72, 0.014, 0.17);

    // Bezier retrieval dashed segments from stack slot 03 right tab to desk top center
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(1.56, -0.14, 0.06),
      new THREE.Vector3(0.84, 0.74, -0.12),
      new THREE.Vector3(0.0, 0.12, 0.0)
    );
    const rawPts = curve.getPoints(48);
    const dashPts: THREE.Vector3[] = [];
    for (let i = 0; i < rawPts.length - 1; i += 2) {
      dashPts.push(rawPts[i], rawPts[i + 1]);
    }
    const ag = new THREE.BufferGeometry().setFromPoints(dashPts);

    // Checkmark tick segments over failing/restored Node 4
    const tPts = [
      new THREE.Vector3(-0.08, 0.17, 0.02),
      new THREE.Vector3(-0.01, 0.14, 0.08),
      new THREE.Vector3(-0.01, 0.14, 0.08),
      new THREE.Vector3(0.11, 0.24, -0.06),
    ];
    const tickG = new THREE.BufferGeometry().setFromPoints(tPts);

    return {
      sheetGeo: sg,
      sheetEdgesGeo: seg,
      tabGeo: tg,
      nodeGeo: ng,
      nodeEdgesGeo: neg,
      scrapGeo: scg,
      apiSlipGeo: asg,
      badgeGeo: bg,
      arcGeo: ag,
      tickGeo: tickG,
      arcPointCount: dashPts.length,
    };
  }, []);

  // Materials created & owned cleanly inside useEffect so React 19 ESLint immutability passes 100%
  const damagedMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const stackPaperMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const stackEdgeMatRef = useRef<THREE.LineBasicMaterial | null>(null);
  const damagedOutlineMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const brokenNodeMatsRef = useRef<THREE.ShaderMaterial[]>([]);
  const restoredNodeMatsRef = useRef<THREE.ShaderMaterial[]>([]);
  const ghostMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const arcMatRef = useRef<THREE.LineBasicMaterial | null>(null);
  const tickMatRef = useRef<THREE.LineBasicMaterial | null>(null);
  const copyAlphaRef = useRef({ value: 1 });
  const badgeAlphaRef = useRef({ value: 0 });
  const copyMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const scrapMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const apiMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const badgeShaderMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const tabShaderMatsRef = useRef<THREE.ShaderMaterial[]>([]);
  const bakeStateRef = useRef<"idle" | "baking" | "ready">("idle");
  const bakeGenRef = useRef(0);
  const bakedAllRef = useRef<BakedSheetResult[]>([]);
  const tabMeshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const apiSlipMeshRef = useRef<THREE.Mesh>(null);
  const scrapMeshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const badgeMeshRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    if (!enabled) return;

    const aMat = new THREE.LineBasicMaterial({ color: "#1B2436" });
    arcMatRef.current = aMat;
    if (arcLineRef.current) arcLineRef.current.material = aMat;

    const tMat = new THREE.LineBasicMaterial({ color: "#1B2436", transparent: true, opacity: 0 });
    tickMatRef.current = tMat;
    if (tickLineRef.current) tickLineRef.current.material = tMat;

    const dMat = createDamagedTearSheetMaterial();
    damagedMatRef.current = dMat;
    if (damagedMeshRef.current) damagedMeshRef.current.material = dMat;

    const dOutMat = createWobblyInkMaterial("#1B2436", 0.85);
    damagedOutlineMatRef.current = dOutMat;
    if (damagedOutlineRef.current) damagedOutlineRef.current.material = dOutMat;

    const stPaper = new THREE.MeshBasicMaterial({ color: "#EAE5DA" });
    stackPaperMatRef.current = stPaper;
    const stEdge = new THREE.LineBasicMaterial({
      color: "#1B2436",
      transparent: true,
      opacity: 0.72,
    });
    stackEdgeMatRef.current = stEdge;

    if (stackRef.current) {
      stackRef.current.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.userData.role === "stack-sheet") {
          obj.material = stPaper;
        } else if (obj instanceof THREE.LineSegments && obj.userData.role === "stack-edge") {
          obj.material = stEdge;
        }
      });
    }

    const bMats = REWIND_NODE_LABELS.map(() => createSketchNodeMaterial());
    brokenNodeMatsRef.current = bMats;
    bMats.forEach((m, i) => {
      const mesh = brokenBlockMeshRefs.current[i];
      if (mesh) mesh.material = m;
    });

    const rMats = REWIND_NODE_LABELS.map(() => createSketchNodeMaterial());
    restoredNodeMatsRef.current = rMats;
    rMats.forEach((m, i) => {
      const mesh = restoredBlockMeshRefs.current[i];
      if (mesh) mesh.material = m;
    });

    const gMat = new THREE.MeshBasicMaterial({
      color: "#B41E30",
      wireframe: true,
      transparent: true,
      opacity: 0,
    });
    ghostMatRef.current = gMat;
    if (ghostMeshRef.current) ghostMeshRef.current.material = gMat;

    // Semantic organic RG8 Ink ShaderMaterials (populated lazily within 1 shot)
    const copyMat = createInkNotebookMaterial({
      sharedAlphaUniform: copyAlphaRef.current,
      ruledPaper: true,
    });
    copyMatRef.current = copyMat;
    if (copyMeshRef.current) copyMeshRef.current.material = copyMat;

    // Scraps: TORN EDIT header (y>0.65 UV) + SyntaxError line 2 (y<0.34 UV) in semantic red; src/calc.py in blue-black!
    const scrapMat = createInkNotebookMaterial({
      sharedAlphaUniform: { value: 1 },
      ruledPaper: false,
      semanticRedRegion: { yMinUv: 0.65, labelBandMaxUv: 0.34 },
      inkColorHex: "#1B2436",
    });
    scrapMatRef.current = scrapMat;
    scrapMeshRefs.current.forEach((m) => {
      if (m) m.material = scrapMat;
    });

    const apiMat = createInkNotebookMaterial({
      sharedAlphaUniform: { value: 1 },
      ruledPaper: false,
    });
    apiMatRef.current = apiMat;
    if (apiSlipMeshRef.current) apiSlipMeshRef.current.material = apiMat;

    const bMat = createInkNotebookMaterial({
      sharedAlphaUniform: badgeAlphaRef.current,
      ruledPaper: false,
    });
    badgeShaderMatRef.current = bMat;
    if (badgeMeshRef.current) badgeMeshRef.current.material = bMat;

    const tMats: THREE.ShaderMaterial[] = [];
    REWIND_TABS.forEach((_, idx) => {
      const mat = createInkNotebookMaterial({
        sharedAlphaUniform: { value: 1 },
        ruledPaper: false,
      });
      tMats.push(mat);
      const mesh = tabMeshRefs.current[idx];
      if (mesh) mesh.material = mat;
    });
    tabShaderMatsRef.current = tMats;

    const runBake = async () => {
      if (bakeStateRef.current !== "idle") return;
      bakeStateRef.current = "baking";
      const myGen = ++bakeGenRef.current;
      const bakedList: BakedSheetResult[] = [];

      const [cleanRes, scrapRes, apiRes, arcRes, ...tabResList] = await Promise.all([
        bakeCleanSnap03InkSheet(),
        bakeTornScrapInkSheet(0),
        bakeExternalApiInkSheet(),
        bakeArcBadgeInkSheet(),
        ...REWIND_TABS.map((lbl) => bakeTabInkSheet(lbl, lbl === REWIND_TARGET_TAB)),
      ]);

      bakedList.push(cleanRes, scrapRes, apiRes, arcRes, ...tabResList);
      if (bakeGenRef.current !== myGen) {
        bakedList.forEach((r) => {
          r.inkTexture.dispose();
          r.stainTexture.dispose();
        });
        return;
      }

      bakedAllRef.current = bakedList;
      bakeStateRef.current = "ready";

      const totalBytes = bakedList.reduce((acc, b) => acc + b.vramBytes, 0);
      inkVramTracker.set("shot06-rewind", totalBytes);

      if (typeof window !== "undefined") {
        window.__APEX_INK_LAYOUTS__ = window.__APEX_INK_LAYOUTS__ ?? {};
        window.__APEX_INK_LAYOUTS__["shot06-snap03"] = {
          protectedRects: cleanRes.protectedRects,
          stainRects: cleanRes.stainRects,
          overlapViolations: cleanRes.overlapViolations,
          inkCoverageRatio: cleanRes.inkCoverageRatio,
          bakeMs: cleanRes.bakeMs,
          vramBytes: cleanRes.vramBytes,
          fallbackUsed: cleanRes.fallbackUsed,
        };
        window.__APEX_INK_LAYOUTS__["shot06-scrap0"] = {
          protectedRects: scrapRes.protectedRects,
          stainRects: scrapRes.stainRects,
          overlapViolations: scrapRes.overlapViolations,
          inkCoverageRatio: scrapRes.inkCoverageRatio,
          bakeMs: scrapRes.bakeMs,
          vramBytes: scrapRes.vramBytes,
          fallbackUsed: scrapRes.fallbackUsed,
        };
      }

      const attach = (m: THREE.ShaderMaterial | null, r: BakedSheetResult) => {
        if (!m) return;
        m.uniforms.uInkTex.value = r.inkTexture;
        m.uniforms.uStainTex.value = r.stainTexture;
        m.uniforms.uHasInk.value = 1.0;
        m.uniforms.uHasStain.value = 1.0;
      };
      attach(copyMatRef.current, cleanRes);
      attach(scrapMatRef.current, scrapRes);
      attach(apiMatRef.current, apiRes);
      attach(badgeShaderMatRef.current, arcRes);
      tabResList.forEach((tr, i) => attach(tabShaderMatsRef.current[i] ?? null, tr));
    };

    const root = rootRef.current;
    if (root) {
      (root as unknown as { __runBake?: () => void }).__runBake = () => {
        void runBake();
      };
    }

    if (Math.abs(getShotState(getEffectiveProgress()).activeIndex - 5) <= 1) {
      void runBake();
    }

    const genRef = bakeGenRef;
    return () => {
      bakeStateRef.current = "idle";
      genRef.current++;
      bakedAllRef.current.forEach((r) => {
        r.inkTexture.dispose();
        r.stainTexture.dispose();
      });
      bakedAllRef.current = [];
      inkVramTracker.remove("shot06-rewind");
      aMat.dispose();
      tMat.dispose();
      dMat.dispose();
      dOutMat.dispose();
      stPaper.dispose();
      stEdge.dispose();
      bMats.forEach((m) => m.dispose());
      rMats.forEach((m) => m.dispose());
      gMat.dispose();
      copyMat.dispose();
      scrapMat.dispose();
      apiMat.dispose();
      bMat.dispose();
      tMats.forEach((m) => m.dispose());
    };
  }, [enabled]);

  useEffect(() => {
    return () => {
      sheetGeo.dispose();
      sheetEdgesGeo.dispose();
      tabGeo.dispose();
      nodeGeo.dispose();
      nodeEdgesGeo.dispose();
      scrapGeo.dispose();
      apiSlipGeo.dispose();
      badgeGeo.dispose();
      arcGeo.dispose();
      tickGeo.dispose();
    };
  }, [
    sheetGeo,
    sheetEdgesGeo,
    tabGeo,
    nodeGeo,
    nodeEdgesGeo,
    scrapGeo,
    apiSlipGeo,
    badgeGeo,
    arcGeo,
    tickGeo,
  ]);

  useFrame(() => {
    const root = rootRef.current;
    if (!root) return;

    const p = getEffectiveProgress();
    const sInfo = getShotState(p);
    const inShot06 = sInfo.activeIndex === 5;

    // 1-shot-ahead lazy baking & far-texture disposal
    const withinOneShot = Math.abs(sInfo.activeIndex - 5) <= 1;
    if (enabled && withinOneShot && bakeStateRef.current === "idle") {
      const fn = (root as unknown as { __runBake?: () => void }).__runBake;
      if (fn) fn();
    } else if (!withinOneShot && bakeStateRef.current === "ready") {
      bakeStateRef.current = "idle";
      bakeGenRef.current++;
      bakedAllRef.current.forEach((r) => {
        r.inkTexture.dispose();
        r.stainTexture.dispose();
      });
      bakedAllRef.current = [];
      inkVramTracker.remove("shot06-rewind");
      [copyMatRef.current, scrapMatRef.current, apiMatRef.current, badgeShaderMatRef.current, ...tabShaderMatsRef.current].forEach(
        (m) => {
          if (m) {
            m.uniforms.uInkTex.value = null;
            m.uniforms.uStainTex.value = null;
            m.uniforms.uHasInk.value = 0.0;
            m.uniforms.uHasStain.value = 0.0;
          }
        }
      );
    }

    if (!enabled || !inShot06) {
      root.visible = false;
      return;
    }

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stainVal = reducedMotion ? 1.0 : clamp01(sInfo.localProgress / 0.14);
    if (copyMatRef.current) copyMatRef.current.uniforms.uStainReveal.value = stainVal;
    if (scrapMatRef.current) scrapMatRef.current.uniforms.uStainReveal.value = stainVal;

    root.visible = true;
    const s = sInfo.localProgress;
    const beat = getRewindBeat(s);

    // Sync React HUD / DOM revert rows deterministically
    updateShotSync({
      shot06RowIdx: beat.rowIdx,
      shot06Restored: beat.restored,
    });

    window.__APEX_REWIND_METRICS__ = {
      s: Number(s.toFixed(4)),
      rowIdx: beat.rowIdx,
      restored: beat.restored,
      bleed: Number(beat.bleed.toFixed(3)),
      tear: Number(beat.tear.toFixed(3)),
      retrieve: Number(beat.retrieve.toFixed(3)),
      restoreBlocks: Number(beat.restoreBlocks.toFixed(3)),
      nodeCount: REWIND_NODE_LABELS.length,
      apiSlipStatic: true,
    };

    // 1. Damaged working sheet + jagged tear discard + ink bleed retract
    if (damagedMatRef.current) {
      damagedMatRef.current.uniforms.uBleed.value = beat.bleed;
      damagedMatRef.current.uniforms.uTear.value = beat.tear;
      damagedMatRef.current.uniforms.uDesat.value = beat.desaturation;
      damagedMatRef.current.uniforms.uFlicker.value = beat.lampFlicker;
    }
    if (damagedOutlineMatRef.current) {
      const oMat = damagedOutlineMatRef.current;
      oMat.uniforms.uStepTime.value = Math.floor(s * 24) / 24;
      oMat.uniforms.uColor.value.set(beat.bleed > 0.25 ? "#B91C2E" : "#111111");
    }
    if (damagedSheetGroupRef.current) {
      const visible = beat.tear < 0.96;
      damagedSheetGroupRef.current.visible = visible;
      const dropEase = beat.tear * beat.tear;
      damagedSheetGroupRef.current.position.set(
        dropEase * 0.45,
        0.032 - dropEase * 2.2,
        dropEase * 0.25
      );
      damagedSheetGroupRef.current.rotation.set(dropEase * 0.14, 0, -dropEase * 0.22);
    }

    // 2. Broken / cracked task blocks on top of damaged sheet (s < 0.35)
    brokenBlockGroupRefs.current.forEach((grp, idx) => {
      if (!grp) return;
      grp.visible = beat.tear < 0.88;
      const mat = brokenNodeMatsRef.current[idx];
      if (!mat) return;
      if (idx === REWIND_FAIL_NODE_INDEX) {
        // Failing block tilts/cracks at s=0, seals slightly before tear out
        grp.rotation.set(0.08 * beat.bleed, -0.06 * beat.bleed, 0.12 * beat.bleed);
        grp.position.set(NODE_X[idx], 0.15, 0);
        mat.uniforms.uFillColor.value.set("#B91C2E");
        mat.uniforms.uInkFillAmount.value = 1.0;
      } else if (idx < REWIND_FAIL_NODE_INDEX) {
        grp.rotation.set(0, 0, 0);
        grp.position.set(NODE_X[idx], 0.15, 0);
        mat.uniforms.uFillColor.value.set("#151517");
        mat.uniforms.uInkFillAmount.value = 1.0;
      } else {
        grp.rotation.set(0, 0, 0);
        grp.position.set(NODE_X[idx], 0.15, 0);
        mat.uniforms.uFillColor.value.set("#EAE5DA");
        mat.uniforms.uInkFillAmount.value = 0.0;
      }
    });

    // 3. Torn edit paper scraps pinned on sheet -> seeded deterministic arcs/spin out of frame
    const scrapEase = beat.scrapDrop * beat.scrapDrop;
    SCRAP_SEEDS.forEach((seed, idx) => {
      const grp = scrapRefs.current[idx];
      if (!grp) return;
      grp.visible = beat.scrapDrop < 0.98;
      grp.position.set(
        seed.startX + scrapEase * seed.dx,
        0.056 + Math.sin(beat.scrapDrop * Math.PI) * 0.42 + scrapEase * seed.dyDrop,
        seed.startZ + scrapEase * seed.dz
      );
      grp.rotation.set(
        scrapEase * seed.spinX,
        seed.startRotY + scrapEase * seed.spinY,
        scrapEase * seed.spinZ
      );
    });

    // 4. Copied SNAP 03 sheet pulling out of stack slot 03 onto the desk (0.35..0.65)
    if (copySheetGroupRef.current) {
      const vis = s >= 0.32;
      copySheetGroupRef.current.visible = vis;
      copyAlphaRef.current.value = clamp01((s - 0.32) / 0.08);
      const rSmooth = 1 - Math.pow(1 - beat.retrieve, 3);
      const arcY = Math.sin(rSmooth * Math.PI) * 0.56;
      // Stack sheet 03 sits at [0, -0.156, 0.08]; copy pulls right toward tab, arcs up, lands [0, 0.03, 0]
      const pullOutX = Math.sin(rSmooth * Math.PI) * 1.18;
      copySheetGroupRef.current.position.set(
        pullOutX,
        lerpNum(-0.156, 0.03, rSmooth) + arcY,
        lerpNum(0.08, 0.0, rSmooth)
      );
      copySheetGroupRef.current.rotation.set(
        0,
        lerpNum(0.05, 0, rSmooth),
        -0.09 * Math.sin(rSmooth * Math.PI)
      );
    }

    // 5. Dashed retrieval arc & shutil.copy2() floating badge (active during RETRIEVE 0.35..0.65)
    if (arcLineRef.current) {
      const showArc = s >= 0.35 && s <= 0.72;
      arcLineRef.current.visible = showArc;
      const drawCount = Math.max(2, Math.floor((beat.retrieve * arcPointCount) / 2) * 2);
      arcLineRef.current.geometry.setDrawRange(0, drawCount);
    }
    if (arcBadgeRef.current) {
      const badgeAlpha =
        s < 0.35
          ? 0
          : s < 0.65
          ? clamp01((s - 0.35) / 0.1)
          : 1 - clamp01((s - 0.65) / 0.12);
      arcBadgeRef.current.visible = badgeAlpha > 0.02;
      badgeAlphaRef.current.value = badgeAlpha;
    }

    // 6. Restored 5 task blocks on top of copied SNAP 03 sheet (0.65..1.0)
    restoredBlockGroupRefs.current.forEach((grp, idx) => {
      if (!grp) return;
      const showRestored = s >= 0.62;
      grp.visible = showRestored;
      const mat = restoredNodeMatsRef.current[idx];
      if (!mat) return;

      const scaleY =
        idx === REWIND_FAIL_NODE_INDEX
          ? lerpNum(0.15, 1.0, 1 - Math.pow(1 - beat.restoreBlocks, 3))
          : 1.0;
      grp.scale.set(1, scaleY, 1);
      grp.position.set(NODE_X[idx], 0.03 + 0.12 * scaleY, 0);
      mat.uniforms.uFillColor.value.set("#111111");
      mat.uniforms.uInkFillAmount.value = 1.0;
    });

    // Hatched ghost of the failed block fading out as Node 4 re-extrudes (0.65..0.85)
    if (ghostMeshRef.current && ghostMatRef.current) {
      const ghostAlpha = s >= 0.65 && s < 0.9 ? 1 - beat.restoreBlocks : 0;
      ghostMeshRef.current.visible = ghostAlpha > 0.02;
      ghostMatRef.current.opacity = ghostAlpha * 0.72;
    }

    // Verification tick over restored Node 4 (TODO(pen-engine): hand-draw tick when pen-all merges)
    if (tickLineRef.current && tickMatRef.current) {
      const tickAlpha = clamp01((s - 0.76) / 0.1);
      tickLineRef.current.visible = tickAlpha > 0.02;
      tickMatRef.current.opacity = tickAlpha;
    }
  });

  if (!enabled) return null;

  return (
    <group ref={rootRef} visible={false}>
      {/* Checkpoint Stack Beneath (originals 01..04 stay intact; tab 03 circled in pencil) */}
      <group ref={stackRef}>
        {REWIND_TABS.map((lbl, idx) => {
          const yPos = -0.1 - idx * 0.028;
          const zTab = -0.45 + idx * 0.3;
          return (
            <group key={lbl} position={[0, yPos, idx === 2 ? 0.02 : 0]}>
              <mesh geometry={sheetGeo} userData={{ role: "stack-sheet" }}>
                <meshBasicMaterial color="#EAE5DA" />
              </mesh>
              <lineSegments geometry={sheetEdgesGeo} userData={{ role: "stack-edge" }}>
                <lineBasicMaterial color="#111111" />
              </lineSegments>
              <mesh
                ref={(el) => {
                  tabMeshRefs.current[idx] = el;
                }}
                geometry={tabGeo}
                position={[1.56, 0.004, zTab]}
              >
                <meshBasicMaterial color="#F4F1EA" />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* External API Call Desk Slip — Stays Static & Unoccluded at Desk Front Edge (scope honesty!) */}
      <mesh
        ref={apiSlipMeshRef}
        geometry={apiSlipGeo}
        position={[-0.92, -0.06, 1.24]}
        rotation={[0, 0.1, 0]}
      >
        <meshBasicMaterial color="#EAE5DA" />
      </mesh>

      {/* Broken Damaged Working Sheet + Jagged Tear Discard (0.00..0.35) */}
      <group ref={damagedSheetGroupRef} position={[0, 0.032, 0]}>
        <mesh ref={damagedMeshRef} geometry={sheetGeo}>
          <meshBasicMaterial color="#F4F1EA" />
        </mesh>
        <lineSegments ref={damagedOutlineRef} geometry={sheetEdgesGeo}>
          <lineBasicMaterial color="#111111" />
        </lineSegments>

        {NODE_X.map((xPos, idx) => (
          <group
            key={`broken-${idx}`}
            ref={(el) => {
              brokenBlockGroupRefs.current[idx] = el;
            }}
            position={[xPos, 0.15, 0]}
          >
            <mesh
              ref={(el) => {
                brokenBlockMeshRefs.current[idx] = el;
              }}
              geometry={nodeGeo}
            >
              <meshBasicMaterial color="#151517" />
            </mesh>
            <lineSegments geometry={nodeEdgesGeo}>
              <lineBasicMaterial color={idx === REWIND_FAIL_NODE_INDEX ? "#B91C2E" : "#111111"} />
            </lineSegments>
          </group>
        ))}

        {/* Three Ragged Torn-Edit Scraps ("src/calc.py SyntaxError line 2") */}
        {SCRAP_SEEDS.map((_, idx) => (
          <group
            key={`scrap-${idx}`}
            ref={(el) => {
              scrapRefs.current[idx] = el;
            }}
          >
            <mesh
              ref={(el) => {
                scrapMeshRefs.current[idx] = el;
              }}
              geometry={scrapGeo}
            >
              <meshBasicMaterial color="#F4F1EA" />
            </mesh>
          </group>
        ))}
      </group>

      {/* Dashed Retrieval Arc + Floating "shutil.copy2()" Badge (0.35..0.65) */}
      <lineSegments ref={arcLineRef} geometry={arcGeo} visible={false}>
        <lineBasicMaterial color="#1B2436" />
      </lineSegments>
      <group ref={arcBadgeRef} position={[0.78, 0.56, -0.05]} rotation={[Math.PI * 0.38, 0.16, 0]} visible={false}>
        <mesh ref={badgeMeshRef} geometry={badgeGeo}>
          <meshBasicMaterial color="#F4F1EA" transparent opacity={0} />
        </mesh>
      </group>

      {/* Restored Copy of Sheet 03 + Solid Re-Extruded Blocks + Fading Ghost + Tick (0.35..1.00) */}
      <group ref={copySheetGroupRef} visible={false}>
        <mesh ref={copyMeshRef} geometry={sheetGeo}>
          <meshBasicMaterial color="#F4F1EA" transparent opacity={1} />
        </mesh>
        <lineSegments geometry={sheetEdgesGeo}>
          <lineBasicMaterial color="#111111" />
        </lineSegments>

        {NODE_X.map((xPos, idx) => (
          <group
            key={`restored-${idx}`}
            ref={(el) => {
              restoredBlockGroupRefs.current[idx] = el;
            }}
            position={[xPos, 0.15, 0]}
            visible={false}
          >
            <mesh
              ref={(el) => {
                restoredBlockMeshRefs.current[idx] = el;
              }}
              geometry={nodeGeo}
            >
              <meshBasicMaterial color="#111111" />
            </mesh>
            <lineSegments geometry={nodeEdgesGeo}>
              <lineBasicMaterial color="#111111" />
            </lineSegments>
          </group>
        ))}

        {/* Hatched Ghost of Failing Node 4 Fading Out as Clean Block Re-Extrudes */}
        <mesh
          ref={ghostMeshRef}
          geometry={nodeGeo}
          position={[NODE_X[REWIND_FAIL_NODE_INDEX], 0.21, 0]}
          rotation={[0.08, -0.06, 0.12]}
          visible={false}
        >
          <meshBasicMaterial color="#B91C2E" wireframe transparent opacity={0} />
        </mesh>

        {/* Restoration Tick Over Clean Node 4 */}
        <group position={[NODE_X[REWIND_FAIL_NODE_INDEX], 0.18, 0]}>
          <lineSegments ref={tickLineRef} geometry={tickGeo} visible={false}>
            <lineBasicMaterial color="#111111" transparent opacity={0} />
          </lineSegments>
        </group>
      </group>
    </group>
  );
}
