"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import * as THREE from "three";
import { registerBakedExportHook } from "../lib/bakedTextureLoader";
import { getLoadState, updateLoadMilestone } from "../lib/loadCoordinator";
import { getMotionMode, reportWebGLFailure, clearWebGLFailure, useMotionMode } from "../lib/motionMode";
import { getPerfFlags, perfRuntime } from "../lib/perfFlags";
import { inkVramTracker } from "../lib/inkPipeline";
import { getEffectiveProgress, scrollStore, subscribeScroll } from "../lib/scrollStore";
import { subscribeShotSync } from "../lib/shotSyncStore";
import { getStageRect } from "../lib/stageStore";
import { SEMANTIC_TOKENS } from "../lib/tokens";

function scrollStoreDebugActive(): boolean {
  return scrollStore.debugOverride !== null;
}
import { SHOTS, clamp01, getShotState, lerpNum } from "../lib/shots";
import { ShotFraming, solveCameraFromFraming } from "../lib/cameraFraming";
import { resolveShotContentFlags } from "../lib/sheetFlags";
import {
  createSketchNodeMaterial,
  createSketchPaperMaterial,
  createWobblyInkMaterial,
} from "../lib/sketchMaterials";
import EvidenceFanScene from "./EvidenceFanScene";
import { EndCardSheetScene } from "./EndCardSheetScene";
import { RewindSheetScene } from "./RewindSheetScene";
import HeroSheetSurface, { heroSheetRuntime } from "./HeroSheetSurface";
import { DioramaScene3D } from "./diorama/DioramaScene3D";
import { buildAgentPenTagTexture } from "../lib/dioramaMaterials";

const NODE_X = [-1.05, -0.52, 0.0, 0.52, 1.05] as const;

interface ProjectedRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

function setBoxFromVisibleObject(root: THREE.Object3D, outBox: THREE.Box3): void {
  outBox.makeEmpty();
  const childBox = new THREE.Box3();
  const stack: THREE.Object3D[] = [root];
  while (stack.length > 0) {
    const obj = stack.pop()!;
    if (!obj.visible) continue;
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
      const geo = obj.geometry;
      if (geo) {
        if (!geo.boundingBox) geo.computeBoundingBox();
        if (geo.boundingBox) {
          childBox.copy(geo.boundingBox).applyMatrix4(obj.matrixWorld);
          outBox.union(childBox);
        }
      }
    }
    for (let i = 0; i < obj.children.length; i++) {
      stack.push(obj.children[i]);
    }
  }
}

function projectBoxToScreen(
  box: THREE.Box3,
  camera: THREE.Camera,
  vw: number,
  vh: number,
  scratchVec: THREE.Vector3
): ProjectedRect {
  const { min, max } = box;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let ix = 0; ix < 2; ix++) {
    const x = ix === 0 ? min.x : max.x;
    for (let iy = 0; iy < 2; iy++) {
      const y = iy === 0 ? min.y : max.y;
      for (let iz = 0; iz < 2; iz++) {
        const z = iz === 0 ? min.z : max.z;
        scratchVec.set(x, y, z).project(camera);
        const sx = (scratchVec.x * 0.5 + 0.5) * vw;
        const sy = (-scratchVec.y * 0.5 + 0.5) * vh;
        if (sx < minX) minX = sx;
        if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
      }
    }
  }

  return {
    left: minX,
    top: minY,
    right: maxX,
    bottom: maxY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  };
}

function rectsIntersect(a: ProjectedRect, b: DOMRect): boolean {
  const tol = 1.5; // sub-pixel tolerance
  return (
    a.left < b.right - tol &&
    a.right > b.left + tol &&
    a.top < b.bottom - tol &&
    a.bottom > b.top + tol
  );
}

function CheckpointStackWorld({
  debugMode,
  isPortrait,
  shot06Enabled,
  shot07Enabled,
  shot08Enabled,
  onHeroReady,
}: {
  debugMode: boolean;
  isPortrait: boolean;
  shot06Enabled: boolean;
  shot07Enabled: boolean;
  shot08Enabled: boolean;
  onHeroReady?: () => void;
}) {
  const { size } = useThree();
  const framingRef = useRef<ShotFraming>({
    ...SHOTS[0].framingStart,
    target: [...SHOTS[0].framingStart.target] as [number, number, number],
  });
  const heroInnerBox = useMemo(() => new THREE.Box3(), []);
  const penWorldBox = useMemo(() => new THREE.Box3(), []);
  const stackEdgeBoxA = useMemo(() => new THREE.Box3(), []);
  const stackEdgeBoxB = useMemo(() => new THREE.Box3(), []);
  const worldBoxPt = useMemo(() => new THREE.Vector3(), []);

  const stageDampRef = useRef({ left: 600, top: 90, width: 720, height: 640 });
  const stageInitializedRef = useRef(false);
  const lastSizeRef = useRef({ w: 0, h: 0 });
  const lastLoggedOverlapRef = useRef(false);

  const scratchBox = useMemo(() => new THREE.Box3(), []);
  const childBox = useMemo(() => new THREE.Box3(), []);
  const scratchVec = useMemo(() => new THREE.Vector3(), []);

  // Shared lightweight procedural geometries
  const sheetGeo = useMemo(() => new THREE.BoxGeometry(3.2, 0.022, 2.15, 6, 1, 4), []);
  const sheetEdgesGeo = useMemo(() => new THREE.EdgesGeometry(sheetGeo), [sheetGeo]);
  const nodeGeo = useMemo(() => new THREE.BoxGeometry(0.3, 0.24, 0.3, 2, 2, 2), []);
  const nodeEdgesGeo = useMemo(() => new THREE.EdgesGeometry(nodeGeo), [nodeGeo]);

  const penLineObj = useMemo(() => {
    const pts = [
      new THREE.Vector3(-1.35, 0.046, -0.78),
      new THREE.Vector3(1.35, 0.046, -0.78),
      new THREE.Vector3(1.35, 0.046, 0.78),
      new THREE.Vector3(-1.35, 0.046, 0.78),
      new THREE.Vector3(-1.35, 0.046, -0.78),
      new THREE.Vector3(NODE_X[0], 0.046, 0),
      new THREE.Vector3(NODE_X[1], 0.046, 0),
      new THREE.Vector3(NODE_X[2], 0.046, 0),
      new THREE.Vector3(NODE_X[3], 0.046, 0),
      new THREE.Vector3(NODE_X[4], 0.046, 0),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: "#111111" });
    return new THREE.Line(geo, mat);
  }, []);

  const paperMat = useMemo(() => createSketchPaperMaterial({ bleedEnabled: false }), []);
  const activePaperMat = useMemo(() => createSketchPaperMaterial({ bleedEnabled: true }), []);
  const wobbleOutlineMat = useMemo(() => createWobblyInkMaterial("#111111", 0.92), []);
  const stackOutlineMat = useMemo(() => createWobblyInkMaterial("#111111", 0.42), []);

  const nodeMats = useMemo(
    () => [
      createSketchNodeMaterial(),
      createSketchNodeMaterial(),
      createSketchNodeMaterial(),
      createSketchNodeMaterial(),
      createSketchNodeMaterial(),
    ],
    []
  );
  const nodeOutlineMats = useMemo(
    () => [
      createWobblyInkMaterial("#525760", 1.0),
      createWobblyInkMaterial("#525760", 1.0),
      createWobblyInkMaterial("#525760", 1.0),
      createWobblyInkMaterial("#525760", 1.0),
      createWobblyInkMaterial("#525760", 1.0),
    ],
    []
  );

  // Scene refs (all visible subjects live inside subjectGroupRef for Box3 projection fitting)
  const subjectGroupRef = useRef<THREE.Group>(null);
  const penLineRef = useRef<THREE.Line>(null);
  const activeSheetGroupRef = useRef<THREE.Group>(null);
  const activeSheetMeshRef = useRef<THREE.Mesh>(null);
  const activeOutlineRef = useRef<THREE.LineSegments>(null);
  const copySheetRef = useRef<THREE.Group>(null);
  const restoreSheetRef = useRef<THREE.Group>(null);
  const stackGroupRef = useRef<THREE.Group>(null);
  const nodeGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const nodeMeshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const nodeOutlineRefs = useRef<(THREE.LineSegments | null)[]>([]);
  const tether1Ref = useRef<THREE.Mesh>(null);
  const tether2Ref = useRef<THREE.Mesh>(null);
  const penRef = useRef<THREE.Group>(null);
  const penBandMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const penNibRef = useRef<THREE.Mesh>(null);
  const penChiselRef = useRef<THREE.Mesh>(null);
  const penChiselMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const agentTagRef = useRef<THREE.Group>(null);
  const tagParentQuat = useMemo(() => new THREE.Quaternion(), []);
  const agentTagTex = useMemo(() => buildAgentPenTagTexture(), []);
  const agentLeaderGeo = useMemo(() => {
    const pts = new Float32Array([0.04, 0.72, 0, 0.24, 0.94, 0]);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pts, 3));
    return g;
  }, []);
  const fpsAccumRef = useRef({ frames: 0, time: 0, lastFps: 60 });
  const cpuRingRef = useRef(new Float32Array(64));
  const cpuRingIdxRef = useRef(0);
  const cpuRingCountRef = useRef(0);
  const lastTexCountRef = useRef(-1);
  const estTexMbRef = useRef(0);
  const stableStreakRef = useRef(0);
  const thermalSamplesRef = useRef<{ t: number; dtMs: number }[]>([]);
  const tierInitializedRef = useRef(false);

  useEffect(() => {
    return () => {
      sheetGeo.dispose();
      sheetEdgesGeo.dispose();
      nodeGeo.dispose();
      nodeEdgesGeo.dispose();
      penLineObj.geometry.dispose();
      (penLineObj.material as THREE.Material).dispose();
      paperMat.dispose();
      activePaperMat.dispose();
      wobbleOutlineMat.dispose();
      stackOutlineMat.dispose();
      nodeMats.forEach((m) => m.dispose());
      nodeOutlineMats.forEach((m) => m.dispose());
      agentTagTex.dispose();
      agentLeaderGeo.dispose();
    };
  }, [
    sheetGeo,
    sheetEdgesGeo,
    nodeGeo,
    nodeEdgesGeo,
    penLineObj,
    paperMat,
    activePaperMat,
    wobbleOutlineMat,
    stackOutlineMat,
    nodeMats,
    nodeOutlineMats,
    agentTagTex,
    agentLeaderGeo,
  ]);

  useFrame((state, delta) => {
    const cpuT0 = performance.now();
    const camera = state.camera;
    const dt = Math.min(delta, 0.05);
    const { calmMotion } = getMotionMode();
    const p = getEffectiveProgress();
    const s = getShotState(p, calmMotion);
    const { activeIndex, localProgress, easedProgress } = s;

    const isDebugJump = scrollStoreDebugActive();
    const steppedTime = calmMotion
      ? 0
      : isDebugJump
        ? Math.floor(p * 240) / 8
        : Math.floor(state.clock.elapsedTime * 8) / 8;

    const useChiselTip = activeIndex === 2 || activeIndex === 6;
    if (penNibRef.current && penChiselRef.current) {
      penNibRef.current.visible = !useChiselTip;
      penChiselRef.current.visible = useChiselTip;
    }

    if (penBandMatRef.current) {
      const bandColor =
        activeIndex === 4 || (activeIndex === 5 && localProgress < 0.7)
          ? SEMANTIC_TOKENS.red.ink
          : activeIndex === 5 && localProgress >= 0.7
            ? SEMANTIC_TOKENS.green.ink
            : activeIndex === 2 || activeIndex === 6
              ? SEMANTIC_TOKENS.amber.highlighter
              : activeIndex === 1
                ? SEMANTIC_TOKENS.cobalt.ink
                : activeIndex === 3
                  ? SEMANTIC_TOKENS.green.ink
                  : SEMANTIC_TOKENS.ink.primary;
      penBandMatRef.current.color.set(bandColor);
    }
    if (penChiselMatRef.current) {
      penChiselMatRef.current.color.set(SEMANTIC_TOKENS.amber.highlighter);
    }

    if (activeOutlineRef.current) {
      const mat = activeOutlineRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uStepTime.value = steppedTime;
    }

    // --- 1. Update Subject Geometries Purely From Scroll Progress ---
    const inDioramaPhase = activeIndex >= 1 && (activeIndex <= 4 || (activeIndex === 5 && shot06Enabled));
    let drawCount = 0;
    if (activeIndex === 0) {
      drawCount = Math.round(clamp01(localProgress * 1.4) * 5);
    } else if (!inDioramaPhase && activeIndex >= 4 && activeIndex === 5 && !shot06Enabled) {
      drawCount = 10;
    } else {
      drawCount = 0;
    }
    if (penLineRef.current) {
      penLineRef.current.geometry.setDrawRange(0, Math.min(10, drawCount));
    }

    if (penRef.current) {
      if (getPerfFlags().off.pen) {
        penRef.current.visible = false;
      } else {
        const jitterX = calmMotion ? 0 : Math.sin(steppedTime * 11.3) * 0.006;
        const jitterY = calmMotion ? 0 : Math.cos(steppedTime * 13.7) * 0.005;

        if (activeIndex === 0) {
          if (heroSheetRuntime.underlineActive) {
            // Momentarily glide nib to draw the red underline stroke under "Undoes", then park right
            const uT = heroSheetRuntime.underlineProgress;
            const xDraw = lerpNum(-1.34, -1.34 + heroSheetRuntime.undoesWidth, uT);
            penRef.current.position.set(xDraw + jitterX, 0.25 + jitterY, -0.25);
          } else {
            // Rest pen cleanly to the right of the sheet (tucked closer in portrait so it stays inside top stage)
            const moveT = clamp01((localProgress - 0.55) / 0.45);
            penRef.current.position.set(
              lerpNum(isPortrait ? 1.48 : 2.08, 1.38, moveT) + jitterX,
              lerpNum(0.26, 0.34, moveT) + jitterY,
              lerpNum(0.18, 0.08, moveT)
            );
          }
          penRef.current.visible = true;
        } else if (activeIndex === 1) {
          // Tuck pen cleanly out of Anatomy Beat callouts, then keep pen + "AI agent" tag well inside viewport
          const lx =
            localProgress < 0.36
              ? -1.45 + jitterX
              : lerpNum(-0.75, 0.32, clamp01((localProgress - 0.36) / 0.55)) + jitterX;
          const lz = 0.64;
          const wx = isPortrait ? -lz : lx;
          const wz = isPortrait ? lx : lz;
          penRef.current.position.set(wx, 0.52 + jitterY, wz);
          penRef.current.visible = localProgress >= 0.36;
        } else if (activeIndex === 2) {
          const lx = 1.38 + jitterX;
          const lz = 0.58;
          penRef.current.position.set(isPortrait ? -lz : lx, 0.32 + jitterY, isPortrait ? lx : lz);
          penRef.current.visible = true;
        } else if (activeIndex === 3) {
          // Track pen nib directly onto FileTile src/calc.py lines while Step 3 executes
          const writingU = clamp01((localProgress - 0.48) / 0.32);
          const isWriting = localProgress >= 0.46 && localProgress <= 0.84;
          const lx = (isWriting ? lerpNum(0.16, 0.6, writingU) : 1.32) + jitterX;
          const lz = isWriting ? (writingU < 0.5 ? 0.62 : 0.72) : 0.72;
          const penY = isWriting ? 0.24 : 0.36;
          penRef.current.position.set(isPortrait ? -lz : lx, penY + jitterY, isPortrait ? lx : lz);
          penRef.current.visible = true;
        } else if (activeIndex === 4) {
          // Shot 05 failure: park pen right of src/calc.py so REJECTED & SyntaxError line 2 stay clear
          const lx = 0.92 + jitterX;
          const lz = 0.88;
          penRef.current.position.set(isPortrait ? -lz : lx, 0.34 + jitterY, isPortrait ? lx : lz);
          penRef.current.visible = true;
        } else if (activeIndex === 5 && shot06Enabled) {
          // Shot 06 restore: stay clipped during spool rewind, then draw final tick, lift off page & rest
          const liftT = clamp01((localProgress - 0.72) / 0.22);
          const lx = lerpNum(0.76, 1.06, liftT) + jitterX * (1 - liftT);
          const lz = lerpNum(0.32, 0.88, liftT);
          penRef.current.position.set(
            isPortrait ? -lz : lx,
            lerpNum(0.36, 0.22, liftT) + Math.sin(liftT * Math.PI) * 0.28 + jitterY * (1 - liftT),
            isPortrait ? lx : lz
          );
          penRef.current.rotation.set(
            lerpNum(0.25, Math.PI * 0.46, liftT),
            lerpNum(0.1, 0.24, liftT),
            lerpNum(-0.52, -1.28, liftT)
          );
          penRef.current.visible = true;
        } else {
          penRef.current.position.set(1.45 + jitterX, 0.25, 0.78);
          penRef.current.rotation.set(0.25, 0.1, -0.52);
          penRef.current.visible = activeIndex < 6;
        }
        if (activeIndex !== 5 || !shot06Enabled) {
          penRef.current.rotation.set(0.25, 0.1, -0.52);
        }
        if (agentTagRef.current) {
          const showAgent =
            (activeIndex === 0 && !heroSheetRuntime.underlineActive) ||
            (activeIndex === 1 && localProgress >= 0.34);
          agentTagRef.current.visible = showAgent;
          if (showAgent) {
            penRef.current.updateMatrixWorld(true);
            penRef.current.getWorldQuaternion(tagParentQuat);
            tagParentQuat.invert().multiply(camera.quaternion);
            agentTagRef.current.quaternion.copy(tagParentQuat);
          }
        }
      }
    }

    if (copySheetRef.current) {
      if (!inDioramaPhase && activeIndex === 2) {
        const cycle = localProgress * 3.99;
        const frac = cycle - Math.floor(cycle);
        const peelLift = Math.sin(frac * Math.PI) * 0.48;
        // Peels upward then slides cleanly BACK INTO the stack beneath the top sheet
        const outSwing = Math.sin(frac * Math.PI) * 0.65;
        copySheetRef.current.visible = true;
        copySheetRef.current.position.set(
          -outSwing,
          0.04 + peelLift - frac * 0.11,
          lerpNum(0, -0.06, frac)
        );
        copySheetRef.current.rotation.set(
          0.04 * Math.sin(frac * Math.PI),
          -0.04 * frac,
          0.18 * Math.sin(frac * Math.PI)
        );
      } else {
        copySheetRef.current.visible = false;
      }
    }

    let cloudLift = 0;
    if (activeIndex === 3) {
      cloudLift = lerpNum(0, 0.85, clamp01(localProgress * 1.35));
    } else if (activeIndex === 4) {
      cloudLift = lerpNum(0.85, 0, clamp01(localProgress * 2.8));
    }

    nodeGroupRefs.current.forEach((grp, idx) => {
      if (!grp) return;
      const showNodes =
        !inDioramaPhase &&
        activeIndex >= 1 &&
        (activeIndex <= 4 || (activeIndex === 5 && !shot06Enabled));
      if (!showNodes) {
        grp.visible = false;
        return;
      }

      let scaleY = 1;
      if (activeIndex === 1) {
        const threshold = idx * 0.14;
        scaleY = clamp01((localProgress - threshold) / 0.28);
        if (scaleY < 0.04) {
          grp.visible = false;
          return;
        }
      } else if (activeIndex === 5) {
        scaleY =
          localProgress < 0.72
            ? 0.85
            : lerpNum(0.85, 1.0, clamp01((localProgress - 0.72) / 0.25));
      }

      grp.visible = true;
      grp.scale.set(1, scaleY, 1);

      const isCloud = idx === 1 || idx === 2;
      const liftY = isCloud ? cloudLift : 0;
      grp.position.set(NODE_X[idx], 0.03 + 0.12 * scaleY + liftY, 0);

      const fillMesh = nodeMeshRefs.current[idx];
      const outlineMesh = nodeOutlineRefs.current[idx];
      if (fillMesh && outlineMesh) {
        const fillMat = fillMesh.material as THREE.ShaderMaterial;
        const edgeMat = outlineMesh.material as THREE.ShaderMaterial;
        edgeMat.uniforms.uStepTime.value = steppedTime;

        if (activeIndex === 1) {
          fillMat.uniforms.uFillColor.value.set("#EAE5DA");
          fillMat.uniforms.uInkFillAmount.value = 0;
          edgeMat.uniforms.uColor.value.set("#525760");
        } else if (activeIndex === 2) {
          fillMat.uniforms.uFillColor.value.set("#F4F1EA");
          fillMat.uniforms.uInkFillAmount.value = 0;
          edgeMat.uniforms.uColor.value.set("#111111");
        } else if (activeIndex === 3) {
          const threshold = idx * 0.2;
          const committed = localProgress >= threshold + 0.08;
          fillMat.uniforms.uFillColor.value.set(committed ? "#151517" : "#F4F1EA");
          fillMat.uniforms.uInkFillAmount.value = committed ? 1.0 : 0.0;
          edgeMat.uniforms.uColor.value.set("#111111");
        } else if (activeIndex === 4) {
          if (idx === 3) {
            fillMat.uniforms.uFillColor.value.set("#B91C2E");
            fillMat.uniforms.uInkFillAmount.value = 0.75;
            edgeMat.uniforms.uColor.value.set("#111111");
          } else if (idx < 3) {
            fillMat.uniforms.uFillColor.value.set("#151517");
            fillMat.uniforms.uInkFillAmount.value = 1.0;
            edgeMat.uniforms.uColor.value.set("#111111");
          } else {
            fillMat.uniforms.uFillColor.value.set("#EAE5DA");
            fillMat.uniforms.uInkFillAmount.value = 0.0;
            edgeMat.uniforms.uColor.value.set("#525760");
          }
        } else if (activeIndex === 5) {
          if (localProgress < 0.45 && idx === 3) {
            fillMat.uniforms.uFillColor.value.set("#B91C2E");
            fillMat.uniforms.uInkFillAmount.value = 0.75;
            edgeMat.uniforms.uColor.value.set("#B91C2E");
          } else if (localProgress >= 0.72 && idx <= 3) {
            fillMat.uniforms.uFillColor.value.set("#151517");
            fillMat.uniforms.uInkFillAmount.value = 1.0;
            edgeMat.uniforms.uColor.value.set("#111111");
          } else if (idx < 3) {
            fillMat.uniforms.uFillColor.value.set("#151517");
            fillMat.uniforms.uInkFillAmount.value = 1.0;
            edgeMat.uniforms.uColor.value.set("#111111");
          } else {
            fillMat.uniforms.uFillColor.value.set("#F4F1EA");
            fillMat.uniforms.uInkFillAmount.value = 0.0;
            edgeMat.uniforms.uColor.value.set("#111111");
          }
        }
      }
    });

    if (tether1Ref.current) {
      tether1Ref.current.visible = !inDioramaPhase && cloudLift > 0.02;
      tether1Ref.current.scale.set(1, Math.max(0.01, cloudLift), 1);
      tether1Ref.current.position.set(NODE_X[1], 0.03 + cloudLift * 0.5, 0);
    }
    if (tether2Ref.current) {
      tether2Ref.current.visible = !inDioramaPhase && cloudLift > 0.02;
      tether2Ref.current.scale.set(1, Math.max(0.01, cloudLift), 1);
      tether2Ref.current.position.set(NODE_X[2], 0.03 + cloudLift * 0.5, 0);
    }

    if (activeSheetMeshRef.current) {
      const mat = activeSheetMeshRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uStepTime.value = steppedTime;
      if (activeIndex === 4) {
        mat.uniforms.uBleed.value = clamp01((localProgress - 0.1) / 0.75);
      } else if (activeIndex === 5 && localProgress < 0.46) {
        mat.uniforms.uBleed.value = 1.0;
      } else {
        mat.uniforms.uBleed.value = 0.0;
      }
    }

    if (activeSheetGroupRef.current) {
      if (inDioramaPhase || (activeIndex === 5 && shot06Enabled)) {
        activeSheetGroupRef.current.visible = false;
      } else if (activeIndex === 5) {
        const tearPhase = clamp01(localProgress / 0.44);
        const catchTilt = Math.sin(clamp01(tearPhase * 2.5) * Math.PI) * 0.09;
        const dropEase = tearPhase * tearPhase;
        activeSheetGroupRef.current.visible = tearPhase < 0.99;
        activeSheetGroupRef.current.position.set(
          dropEase * 1.4,
          0.03 + catchTilt - dropEase * 4.8,
          dropEase * 0.55
        );
        activeSheetGroupRef.current.rotation.set(
          dropEase * 0.32,
          -dropEase * 0.25,
          -dropEase * 0.48
        );
      } else if (activeIndex >= 6) {
        activeSheetGroupRef.current.visible = false;
      } else {
        activeSheetGroupRef.current.visible = true;
        activeSheetGroupRef.current.position.set(0, 0.03, 0);
        activeSheetGroupRef.current.rotation.set(0, 0, 0);
      }
    }

    if (restoreSheetRef.current) {
      if (activeIndex === 5 && shot06Enabled) {
        restoreSheetRef.current.visible = false;
      } else if (activeIndex === 5) {
        const riseT = clamp01((localProgress - 0.34) / 0.46);
        const smooth = 1 - Math.pow(1 - riseT, 3);
        const arcY = Math.sin(smooth * Math.PI) * 0.48;
        restoreSheetRef.current.visible = true;
        restoreSheetRef.current.position.set(
          lerpNum(-1.45, 0, smooth),
          lerpNum(-0.14, 0.03, smooth) + arcY,
          lerpNum(-0.2, 0, smooth)
        );
        restoreSheetRef.current.rotation.set(
          0,
          lerpNum(-0.08, 0, smooth),
          (1 - smooth) * 0.1 * Math.sin(smooth * Math.PI)
        );
      } else if (activeIndex >= 6) {
        restoreSheetRef.current.visible =
          activeIndex === 7 && !shot08Enabled ? localProgress > 0.65 : false;
        restoreSheetRef.current.position.set(0, 0.03, 0);
        restoreSheetRef.current.rotation.set(0, 0, 0);
      } else {
        restoreSheetRef.current.visible = false;
      }
    }

    if (stackGroupRef.current) {
      const hidePlaceholderForShot06 = shot06Enabled && activeIndex === 5;
      const hidePlaceholderForShot07 = shot07Enabled && activeIndex === 6;
      const hidePlaceholderForShot08 = shot08Enabled && activeIndex === 7;
      stackGroupRef.current.visible =
        !inDioramaPhase &&
        !hidePlaceholderForShot06 &&
        !hidePlaceholderForShot07 &&
        !hidePlaceholderForShot08;
      let fanT = 0;
      if (!shot07Enabled) {
        if (activeIndex === 6) fanT = easedProgress;
        else if (activeIndex === 7) fanT = 1 - easedProgress;
      }

      // In Shot 01, step stack edges visibly beneath bottom-right of top sheet
      const shot01StepT =
        activeIndex === 0 ? 1 - clamp01((localProgress - 0.45) / 0.45) : 0;

      stackGroupRef.current.children.forEach((child, idx) => {
        const offset = idx - 2;
        const depthStep = 4 - idx;
        const spreadX = offset * 0.84 * fanT + depthStep * 0.065 * shot01StepT;
        const spreadZ = Math.abs(offset) * 0.14 * fanT + depthStep * 0.055 * shot01StepT;
        const restY = -0.14 + idx * 0.028;
        const fanY = -0.02 + idx * 0.018;
        child.position.set(spreadX, lerpNum(restY, fanY, fanT), spreadZ);
        child.rotation.set(0, -offset * 0.18 * fanT + (1 - fanT) * (offset * 0.012), 0);
      });
    }

    // Shot 01 subtle -6 deg yaw on subject group easing smoothly to 0 before Shot 02
    if (subjectGroupRef.current) {
      subjectGroupRef.current.rotation.y = s.subjectYawY;
    }

    // --- 2. Framing-Locked Orbit Camera Solver (interpolates framing parameters, never raw positions) ---
    scratchBox.makeEmpty();
    if (subjectGroupRef.current) {
      subjectGroupRef.current.updateMatrixWorld(true);
      subjectGroupRef.current.children.forEach((child) => {
        if (!child.visible) return;
        // Ignore falling torn sheet below desk floor so camera stays locked on clean desk stack
        if (child === activeSheetGroupRef.current && child.position.y < -0.25) return;
        setBoxFromVisibleObject(child, childBox);
        if (!childBox.isEmpty()) {
          scratchBox.union(childBox);
        }
      });
    }
    if (scratchBox.isEmpty()) {
      scratchBox.set(new THREE.Vector3(-1.6, -0.2, -1.1), new THREE.Vector3(1.6, 0.5, 1.1));
    }

    const stageRect = getStageRect(activeIndex);
    const sizeChanged =
      lastSizeRef.current.w !== size.width || lastSizeRef.current.h !== size.height;
    lastSizeRef.current.w = size.width;
    lastSizeRef.current.h = size.height;

    if (!stageInitializedRef.current || isDebugJump || sizeChanged) {
      stageDampRef.current = { ...stageRect };
      stageInitializedRef.current = true;
    } else {
      stageDampRef.current.left = THREE.MathUtils.damp(stageDampRef.current.left, stageRect.left, 14, dt);
      stageDampRef.current.top = THREE.MathUtils.damp(stageDampRef.current.top, stageRect.top, 14, dt);
      stageDampRef.current.width = THREE.MathUtils.damp(stageDampRef.current.width, stageRect.width, 14, dt);
      stageDampRef.current.height = THREE.MathUtils.damp(stageDampRef.current.height, stageRect.height, 14, dt);
    }

    const sw = Math.max(80, stageDampRef.current.width);
    const stageCx = stageDampRef.current.left + sw * 0.5;
    // Lock vertical framing to HUD-safe center band (prevents vertical drift into header when shots scroll past)
    const verticalSafeCy = size.height * 0.51;

    const targetFraming = s.framing;
    const fCur = framingRef.current;
    if (isDebugJump || sizeChanged) {
      fCur.target = [...targetFraming.target] as [number, number, number];
      fCur.yaw = targetFraming.yaw;
      fCur.pitch = targetFraming.pitch;
      fCur.roll = targetFraming.roll;
      fCur.fov = targetFraming.fov;
      fCur.fillFraction = targetFraming.fillFraction;
      fCur.mobileFillFraction = targetFraming.mobileFillFraction;
      fCur.viewOffsetX = targetFraming.viewOffsetX;
      fCur.viewOffsetY = targetFraming.viewOffsetY;
    } else {
      const lambda = calmMotion ? 26 : activeIndex === 4 && localProgress < 0.16 ? 22 : 12;
      fCur.target[0] = THREE.MathUtils.damp(fCur.target[0], targetFraming.target[0], lambda, dt);
      fCur.target[1] = THREE.MathUtils.damp(fCur.target[1], targetFraming.target[1], lambda, dt);
      fCur.target[2] = THREE.MathUtils.damp(fCur.target[2], targetFraming.target[2], lambda, dt);
      fCur.yaw = THREE.MathUtils.damp(fCur.yaw, targetFraming.yaw, lambda, dt);
      fCur.pitch = THREE.MathUtils.damp(fCur.pitch, targetFraming.pitch, lambda, dt);
      fCur.roll = THREE.MathUtils.damp(fCur.roll, targetFraming.roll, lambda, dt);
      fCur.fov = THREE.MathUtils.damp(fCur.fov, targetFraming.fov, lambda, dt);
      fCur.fillFraction = THREE.MathUtils.damp(fCur.fillFraction, targetFraming.fillFraction, lambda, dt);
      fCur.mobileFillFraction = THREE.MathUtils.damp(fCur.mobileFillFraction, targetFraming.mobileFillFraction, lambda, dt);
      fCur.viewOffsetX = THREE.MathUtils.damp(fCur.viewOffsetX, targetFraming.viewOffsetX, lambda, dt);
      fCur.viewOffsetY = THREE.MathUtils.damp(fCur.viewOffsetY, targetFraming.viewOffsetY, lambda, dt);
    }

    // Hero Shot 01 starts slightly left (-0.06), blending cleanly into [data-stage] horizontal center for Shots 02..08
    // Keep Shot 07 fan >= 72px clear left of the right rail and clear of left/right DOM cards
    const stageBlend = activeIndex === 0 ? clamp01((localProgress - 0.35) / 0.55) : 1.0;
    const heroCx = size.width * (0.5 + fCur.viewOffsetX);
    let targetStageCx = stageCx;
    const halfEstW = size.width * fCur.fillFraction * 0.5;
    const isLeftStage = SHOTS[activeIndex]?.stage === "left";
    if (size.width >= 1600) {
      targetStageCx = isLeftStage
        ? Math.min(stageCx, stageDampRef.current.left + stageDampRef.current.width - halfEstW - 16)
        : Math.max(stageCx, stageDampRef.current.left + halfEstW + 16);
    } else if (shot07Enabled && activeIndex === 6 && size.width >= 1024) {
      // Reserve right rail (~72px) + >= 72px safety gutter on the right; Shot 07 compact card ends at ~440px left
      const maxRightAllowed = size.width - 130;
      const fanHalfW = halfEstW * 1.38;
      const cardSafeLeft = Math.min(stageDampRef.current.left, 456);
      const minLeftAllowed = cardSafeLeft + halfEstW * 0.98;
      targetStageCx = Math.max(minLeftAllowed, Math.min(stageCx, maxRightAllowed - fanHalfW));
    } else if (activeIndex === 5 && size.width >= 1024) {
      // Keep Shot 06 right-edge gate clear of HUD right rail while clear of left DOM card
      const maxRightAllowed = size.width - 132;
      const stackHalfW = halfEstW * 0.96;
      const minLeftAllowed = stageDampRef.current.left + halfEstW * 0.92;
      targetStageCx = Math.max(minLeftAllowed, Math.min(stageCx, maxRightAllowed - stackHalfW));
    }
    const desiredCenter: [number, number] | undefined = isPortrait
      ? [stageCx, stageDampRef.current.top + stageDampRef.current.height * 0.52]
      : size.width >= 768
        ? [lerpNum(heroCx, targetStageCx, stageBlend), verticalSafeCy]
        : undefined;

    const solved = solveCameraFromFraming(fCur, size.width, size.height, {
      subjectYawY: s.subjectYawY,
      shakeOffset: s.shakeOffset,
      screenCenterOverride: desiredCenter,
    });

    if (camera instanceof THREE.PerspectiveCamera) {
      if (isPortrait && (solved.viewOffsetPx[0] !== 0 || solved.viewOffsetPx[1] !== 0)) {
        camera.setViewOffset(
          size.width,
          size.height,
          solved.viewOffsetPx[0],
          solved.viewOffsetPx[1],
          size.width,
          size.height
        );
      } else {
        camera.clearViewOffset();
      }
      camera.fov = solved.fov;
      camera.position.set(solved.cameraPos[0], solved.cameraPos[1], solved.cameraPos[2]);
      camera.up.set(0, 1, 0);
      camera.lookAt(solved.target[0], solved.target[1], solved.target[2]);
      if (solved.roll !== 0) {
        camera.rotateZ(solved.roll);
      }
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
    }

    // Expose Shot 01 projected text/controls vs pen & stack-edge bounding rects/quads for Playwright acceptance
    if (activeIndex === 0 && activeSheetGroupRef.current && penRef.current) {
      activeSheetGroupRef.current.updateMatrixWorld(true);
      const m = activeSheetGroupRef.current.matrixWorld;
      const projectPt = (pt: THREE.Vector3): [number, number] => {
        pt.project(camera);
        return [(pt.x * 0.5 + 0.5) * size.width, (-pt.y * 0.5 + 0.5) * size.height];
      };
      const projectQuad = (mat: THREE.Matrix4, pts: [number, number, number][]): [number, number][] =>
        pts.map(([qx, qy, qz]) => projectPt(worldBoxPt.set(qx, qy, qz).applyMatrix4(mat)));

      heroInnerBox.makeEmpty();
      const innerCorners: [number, number, number][] = [
        [-1.36, 0.015, -0.88],
        [1.36, 0.015, -0.88],
        [1.36, 0.02, 0.9],
        [-1.36, 0.02, 0.9],
      ];
      for (const [cx, cy, cz] of innerCorners) {
        worldBoxPt.set(cx, cy, cz).applyMatrix4(m);
        heroInnerBox.expandByPoint(worldBoxPt);
      }
      penWorldBox.setFromObject(penRef.current);

      const sy = subjectGroupRef.current ? subjectGroupRef.current.matrixWorld : m;
      const stackRightPts: [number, number, number][] = [
        [1.61, -0.02, -0.95],
        [1.86, -0.02, -0.85],
        [1.86, -0.02, 1.28],
        [1.61, -0.02, 1.08],
      ];
      const stackBottomPts: [number, number, number][] = [
        [-1.55, -0.02, 1.085],
        [1.86, -0.02, 1.085],
        [1.86, -0.02, 1.295],
        [-1.34, -0.02, 1.295],
      ];

      stackEdgeBoxA.makeEmpty();
      for (const [sx, _, sz] of stackRightPts) {
        stackEdgeBoxA.expandByPoint(worldBoxPt.set(sx, _, sz).applyMatrix4(sy));
      }
      stackEdgeBoxB.makeEmpty();
      for (const [sx, _, sz] of stackBottomPts) {
        stackEdgeBoxB.expandByPoint(worldBoxPt.set(sx, _, sz).applyMatrix4(sy));
      }

      const sheetFullBox = new THREE.Box3().setFromObject(activeSheetMeshRef.current!);
      const win = window as unknown as {
        __APEX_HERO_SHEET_BOUNDS__?: {
          sheetRect: ProjectedRect;
          textAndControlsRect: ProjectedRect;
          textAndControlsQuad: [number, number][];
          penRect: ProjectedRect;
          stackRightEdgeRect: ProjectedRect;
          stackRightEdgeQuad: [number, number][];
          stackBottomEdgeRect: ProjectedRect;
          stackBottomEdgeQuad: [number, number][];
          angleDeg: number;
        };
      };
      win.__APEX_HERO_SHEET_BOUNDS__ = {
        sheetRect: projectBoxToScreen(sheetFullBox, camera, size.width, size.height, scratchVec),
        textAndControlsRect: projectBoxToScreen(heroInnerBox, camera, size.width, size.height, scratchVec),
        textAndControlsQuad: projectQuad(m, innerCorners),
        penRect: projectBoxToScreen(penWorldBox, camera, size.width, size.height, scratchVec),
        stackRightEdgeRect: projectBoxToScreen(stackEdgeBoxA, camera, size.width, size.height, scratchVec),
        stackRightEdgeQuad: projectQuad(sy, stackRightPts),
        stackBottomEdgeRect: projectBoxToScreen(stackEdgeBoxB, camera, size.width, size.height, scratchVec),
        stackBottomEdgeQuad: projectQuad(sy, stackBottomPts),
        angleDeg: heroSheetRuntime.angleDeg,
      };
    }

    // --- 3. ?debug=1 Live Overlap Guard (Projected Subject Box3 vs All Visible [data-card] Rects) ---
    const isSyncedViewport =
      Math.abs(size.width - window.innerWidth) <= 2 &&
      Math.abs(size.height - window.innerHeight) <= 2;

    if (
      isSyncedViewport &&
      (isPortrait || getLoadState().introUnlocked) &&
      (debugMode || (window as unknown as { __APEX_RUN_OVERLAP_CHECK__?: boolean }).__APEX_RUN_OVERLAP_CHECK__)
    ) {
      const finalBox = projectBoxToScreen(scratchBox, camera, size.width, size.height, scratchVec);
      const cardEls = document.querySelectorAll<HTMLElement>("[data-card]");
      const hitRects: ProjectedRect[] = [];
      let anyOverlap = false;

      cardEls.forEach((el) => {
        if (el.closest("[aria-hidden='true']") || el.closest("[inert]")) return;
        const cs = getComputedStyle(el);
        if (Number(cs.opacity) < 0.95 || cs.visibility === "hidden") return;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0 || r.bottom <= 0 || r.top >= size.height) return;
        hitRects.push({
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        });
        if (rectsIntersect(finalBox, r)) {
          anyOverlap = true;
        }
      });

      const win = window as unknown as {
        __APEX_OVERLAP_REPORT__?: {
          shotIndex: number;
          overlaps: boolean;
          subjectBox: ProjectedRect;
          stageRect: typeof stageRect;
          cardRects: ProjectedRect[];
        };
      };
      win.__APEX_OVERLAP_REPORT__ = {
        shotIndex: activeIndex,
        overlaps: anyOverlap,
        subjectBox: finalBox,
        stageRect,
        cardRects: hitRects,
      };

      const subjEl = document.getElementById("apex-debug-subject-box");
      if (subjEl) {
        subjEl.style.left = `${finalBox.left}px`;
        subjEl.style.top = `${finalBox.top}px`;
        subjEl.style.width = `${finalBox.width}px`;
        subjEl.style.height = `${finalBox.height}px`;
        subjEl.style.borderColor = anyOverlap ? "#DC2626" : "#15803D";
        subjEl.style.backgroundColor = anyOverlap
          ? "rgba(220, 38, 38, 0.16)"
          : "rgba(21, 128, 61, 0.06)";
      }

      const stEl = document.getElementById("apex-debug-stage-rect");
      if (stEl) {
        stEl.style.left = `${stageRect.left}px`;
        stEl.style.top = `${stageRect.top}px`;
        stEl.style.width = `${stageRect.width}px`;
        stEl.style.height = `${stageRect.height}px`;
      }

      if (anyOverlap && !lastLoggedOverlapRef.current) {
        console.error("[APEX OVERLAP] Subject Box3 intersects [data-card]", {
          shotIndex: activeIndex,
          subjectBox: finalBox,
          cardRects: hitRects,
        });
      }
      lastLoggedOverlapRef.current = anyOverlap;
    }

    // Initialize Mobile Tier 1 start vs Desktop Tier 3 (unless ?tier= override is set)
    if (!tierInitializedRef.current) {
      tierInitializedRef.current = true;
      const flags = getPerfFlags();
      const mobTiered = isPortrait || getMotionMode().isTouch;
      perfRuntime.isMobileTiered = mobTiered;
      perfRuntime.vramBudgetMB = mobTiered ? 48 : 80;
      perfRuntime.activeTier = flags.tierOverride ?? (mobTiered ? 1 : 3);
      perfRuntime.stableFrameStreak = 0;
      perfRuntime.thermalLocked = false;
      perfRuntime.thermalDowngradeReason = null;
    }

    // Demand-mode invalidation: keep rendering ONLY while camera/damping settles (zero idle GPU burn)
    const camErr =
      Math.abs(fCur.yaw - targetFraming.yaw) +
      Math.abs(fCur.pitch - targetFraming.pitch) +
      Math.abs(fCur.fov - targetFraming.fov) +
      Math.abs(fCur.fillFraction - targetFraming.fillFraction);
    if ((calmMotion || isPortrait || getMotionMode().isTouch) && camErr > 0.0008) {
      state.invalidate();
    }

    // Mobile Tier 1 -> Tier 2 promotion after 60 consecutive stable frames (never if ?tier= or thermalLocked)
    const rawDeltaMs = delta * 1000;
    const nowPerf = performance.now();
    const tierOv = getPerfFlags().tierOverride;
    if (
      tierOv === null &&
      !perfRuntime.thermalLocked &&
      perfRuntime.isMobileTiered &&
      perfRuntime.activeTier === 1 &&
      rawDeltaMs > 0.5 &&
      rawDeltaMs <= 24
    ) {
      stableStreakRef.current += 1;
      perfRuntime.stableFrameStreak = stableStreakRef.current;
      if (stableStreakRef.current >= 60) {
        perfRuntime.activeTier = 2;
      }
    } else if (rawDeltaMs > 28) {
      stableStreakRef.current = 0;
    }

    // Irreversible rolling 20-second thermal guard (never oscillates back up once tripped)
    if (tierOv === null && !perfRuntime.thermalLocked && rawDeltaMs > 0.5 && rawDeltaMs < 250) {
      const buf = thermalSamplesRef.current;
      buf.push({ t: nowPerf, dtMs: rawDeltaMs });
      const cutoff = nowPerf - 20000;
      while (buf.length > 0 && buf[0].t < cutoff) {
        buf.shift();
      }
      if (buf.length >= 120 && buf[buf.length - 1].t - buf[0].t >= 20000) {
        const sortedDt = buf.map((x) => x.dtMs).sort((a, b) => a - b);
        const p95Dt = sortedDt[Math.floor(sortedDt.length * 0.95)] ?? 0;
        const threshold = perfRuntime.isMobileTiered ? 28 : 22;
        if (p95Dt > threshold && perfRuntime.activeTier > 1) {
          perfRuntime.activeTier = (perfRuntime.activeTier - 1) as 1 | 2 | 3;
          perfRuntime.thermalLocked = true;
          perfRuntime.thermalDowngradeReason = `20s p95 ${p95Dt.toFixed(1)}ms > ${threshold}ms`;
        }
      }
    }

    // --- 4. Performance & Camera Telemetry Recording (Zero Allocations) ---
    const cpuFrameMs = performance.now() - cpuT0;
    const ring = cpuRingRef.current;
    ring[cpuRingIdxRef.current] = cpuFrameMs;
    cpuRingIdxRef.current = (cpuRingIdxRef.current + 1) & 63;
    if (cpuRingCountRef.current < 64) cpuRingCountRef.current += 1;

    perfRuntime.cameraYaw = fCur.yaw;
    perfRuntime.cameraPitch = fCur.pitch;
    perfRuntime.cameraDist = solved.distance;

    (
      window as unknown as {
        __APEX_CAMERA_STATE__?: { p: number; yaw: number; pitch: number; dist: number };
      }
    ).__APEX_CAMERA_STATE__ = {
      p,
      yaw: fCur.yaw,
      pitch: fCur.pitch,
      dist: solved.distance,
    };

    fpsAccumRef.current.frames += 1;
    fpsAccumRef.current.time += Math.max(delta, 0.001);
    if (fpsAccumRef.current.time >= 0.35) {
      const fpsVal = Math.round(fpsAccumRef.current.frames / fpsAccumRef.current.time);
      fpsAccumRef.current.lastFps = fpsVal;
      fpsAccumRef.current.frames = 0;
      fpsAccumRef.current.time = 0;

      const sampleCnt = cpuRingCountRef.current;
      const sorted = Array.from(ring.subarray(0, sampleCnt)).sort((a, b) => a - b);
      const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? cpuFrameMs;

      const texCount = state.gl.info.memory.textures;
      if (texCount !== lastTexCountRef.current) {
        lastTexCountRef.current = texCount;
        const seen = new Set<THREE.Texture>();
        let bytes = inkVramTracker.getTotalBytes();
        state.scene.traverse((obj) => {
          const mat = (obj as THREE.Mesh).material;
          if (!mat) return;
          const mats = Array.isArray(mat) ? mat : [mat];
          for (const m of mats) {
            const bm = m as THREE.MeshBasicMaterial;
            if (bm.map && !seen.has(bm.map)) {
              seen.add(bm.map);
              const img = bm.map.image as { width?: number; height?: number } | undefined;
              const w = img?.width ?? 256;
              const h = img?.height ?? 256;
              bytes += w * h * 4 * (bm.map.generateMipmaps ? 1.33 : 1.0);
            }
          }
        });
        estTexMbRef.current = Number((bytes / (1024 * 1024)).toFixed(2));
      }

      const perfMem = (
        performance as unknown as { memory?: { usedJSHeapSize: number } }
      ).memory;
      const usedJSHeapMB = perfMem
        ? Number((perfMem.usedJSHeapSize / (1024 * 1024)).toFixed(2))
        : null;

      perfRuntime.fps = fpsVal;
      perfRuntime.cpuFrameMs = Number(cpuFrameMs.toFixed(2));
      perfRuntime.cpuP95Ms = Number(p95.toFixed(2));
      perfRuntime.dpr = Number(state.gl.getPixelRatio().toFixed(2));
      perfRuntime.geometries = state.gl.info.memory.geometries;
      perfRuntime.textures = texCount;
      perfRuntime.calls = state.gl.info.render.calls;
      perfRuntime.triangles = state.gl.info.render.triangles;
      perfRuntime.estTextureMB = estTexMbRef.current;
      perfRuntime.usedJSHeapMB = usedJSHeapMB;

      (
        window as unknown as {
          __APEX_PERF_METRICS__?: typeof perfRuntime;
        }
      ).__APEX_PERF_METRICS__ = { ...perfRuntime };
    }
  });

  return (
    <>
      <color attach="background" args={["#F4F1EA"]} />

      {/* Warm Paper Desk Plane + Architectural Pencil Grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.22, 0]}>
        <planeGeometry args={[36, 36]} />
        <meshBasicMaterial color="#EAE5DA" />
      </mesh>
      <gridHelper args={[24, 36, "#DFDAD0", "#E5E0D5"]} position={[0, -0.215, 0]} />

      {/* Primary Subject Group Bounded Cleanly Inside Active [data-stage] */}
      <group ref={subjectGroupRef}>
        {/* 5 Archive Stack Sheets */}
        <group ref={stackGroupRef}>
          {[0, 1, 2, 3, 4].map((idx) => (
            <group key={idx}>
              <mesh geometry={sheetGeo} material={paperMat} />
              <lineSegments geometry={sheetEdgesGeo} material={stackOutlineMat} />
            </group>
          ))}
        </group>

        {/* Shots 02-06 Unified Paper-Craft Diorama */}
        <DioramaScene3D penPositionRef={penRef} isPortrait={isPortrait} />

        {/* Legacy RewindSheetScene retained cleanly off when DioramaScene3D owns Shot 06 */}
        <RewindSheetScene enabled={false} />

        {/* Shot 07: Five Real Lab Notebook Evidence Sheets (behind ?sheets=07 flag) */}
        <EvidenceFanScene enabled={shot07Enabled} />

        {/* Shot 08: End Card Contact / Colophon Letterhead Sheet (behind ?sheets=08 flag) */}
        <EndCardSheetScene enabled={shot08Enabled} />

        {/* Peeling Snapshot Copy Sheet (Shot 03) */}
        <group ref={copySheetRef} visible={false}>
          <mesh geometry={sheetGeo} material={paperMat} />
          <lineSegments geometry={sheetEdgesGeo} material={wobbleOutlineMat} />
        </group>

        {/* Clean SNAP 03 Restored Sheet (Shot 06) */}
        <group ref={restoreSheetRef} visible={false}>
          <mesh geometry={sheetGeo} material={paperMat} />
          <lineSegments geometry={sheetEdgesGeo} material={wobbleOutlineMat} />
        </group>

        {/* Primary Active Top Sheet (renders Shot 01 Hero Surface, Shot 05 uBleed, tears in Shot 06) */}
        <group ref={activeSheetGroupRef} position={[0, 0.03, 0]}>
          <mesh ref={activeSheetMeshRef} geometry={sheetGeo} material={activePaperMat} />
          <lineSegments ref={activeOutlineRef} geometry={sheetEdgesGeo} material={wobbleOutlineMat} />
          <HeroSheetSurface
            sheetGroupRef={activeSheetGroupRef}
            isPortrait={isPortrait}
            onReady={onHeroReady ?? (() => {})}
          />
        </group>

        {/* Pen Draw-On Perimeter & DAG Spine Line */}
        <primitive ref={penLineRef} object={penLineObj} />

        {/* Cloud Vertical Ink Tethers (Shot 04: N2 & N3) */}
        <mesh ref={tether1Ref} visible={false}>
          <cylinderGeometry args={[0.007, 0.007, 1, 6]} />
          <meshBasicMaterial color="#525760" />
        </mesh>
        <mesh ref={tether2Ref} visible={false}>
          <cylinderGeometry args={[0.007, 0.007, 1, 6]} />
          <meshBasicMaterial color="#525760" />
        </mesh>

        {/* 5 Extruded Paper-Block DAG Nodes */}
        {NODE_X.map((xPos, idx) => (
          <group
            key={idx}
            ref={(el) => {
              nodeGroupRefs.current[idx] = el;
            }}
            position={[xPos, 0.15, 0]}
            visible={false}
          >
            <mesh
              ref={(el) => {
                nodeMeshRefs.current[idx] = el;
              }}
              geometry={nodeGeo}
              material={nodeMats[idx]}
            />
            <lineSegments
              ref={(el) => {
                nodeOutlineRefs.current[idx] = el;
              }}
              geometry={nodeEdgesGeo}
              material={nodeOutlineMats[idx]}
            />
          </group>
        ))}

        {/* Minimal Technical Pen + Swappable Chisel Highlighter Tip */}
        <group ref={penRef} position={[1.25, 0.4, 0.65]} rotation={[0.25, 0.1, -0.52]}>
          <mesh position={[0, 0.55, 0]}>
            <cylinderGeometry args={[0.04, 0.052, 1.0, 10]} />
            <meshBasicMaterial color={SEMANTIC_TOKENS.ink.primary} />
          </mesh>
          <mesh position={[0, -0.02, 0]}>
            <cylinderGeometry args={[0.048, 0.042, 0.12, 10]} />
            <meshBasicMaterial ref={penBandMatRef} color={SEMANTIC_TOKENS.ink.primary} />
          </mesh>
          <mesh ref={penNibRef} position={[0, -0.17, 0]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.042, 0.2, 8]} />
            <meshBasicMaterial color="#33373E" />
          </mesh>
          <mesh
            ref={penChiselRef}
            visible={false}
            position={[0, -0.15, 0]}
            rotation={[0, 0, -0.26]}
          >
            <boxGeometry args={[0.088, 0.14, 0.036]} />
            <meshBasicMaterial ref={penChiselMatRef} color={SEMANTIC_TOKENS.amber.highlighter} />
          </mesh>
          {/* Pen-lettered "AI agent" callout tag + leader line in Shots 01 & 02 */}
          <group ref={agentTagRef} position={[0.16, 0.78, 0.0]}>
            <lineSegments geometry={agentLeaderGeo} position={[-0.16, -0.78, 0]}>
              <lineBasicMaterial color={SEMANTIC_TOKENS.ink.primary} />
            </lineSegments>
            <mesh position={[0.18, 0.18, 0]}>
              <planeGeometry args={[0.42, 0.14]} />
              <meshBasicMaterial map={agentTagTex} toneMapped={false} />
            </mesh>
          </group>
        </group>
      </group>
    </>
  );
}

function DemandModeInvalidator({ active }: { active: boolean }) {
  const { invalidate } = useThree();
  useEffect(() => {
    if (!active) return;
    invalidate();
    const unsubScroll = subscribeScroll(() => invalidate());
    const unsubSync = subscribeShotSync(() => invalidate());
    return () => {
      unsubScroll();
      unsubSync();
    };
  }, [active, invalidate]);
  return null;
}

export default function CheckpointCanvas({ onHeroReady }: { onHeroReady?: () => void }) {
  const { isPortrait, isTouch, calmMotion } = useMotionMode();
  const isMobileCap = isPortrait || isTouch;
  const [dpr, setDpr] = useState(isMobileCap ? 1.25 : 1.5);
  const [fastScroll, setFastScroll] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [debugMode, setDebugMode] = useState(false);
  const [sheetFlags, setSheetFlags] = useState(() => resolveShotContentFlags(""));
  const [sceneKey, setSceneKey] = useState(0);
  const lossTimerRef = useRef<number | null>(null);
  const contextCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      if (lossTimerRef.current !== null) window.clearTimeout(lossTimerRef.current);
      contextCleanupRef.current?.();
    };
  }, []);

  useEffect(() => {
    updateLoadMilestone({ chunkLoaded: true });
    const raf = requestAnimationFrame(() => {
      if (window.location.search.includes("debug=1")) {
        setDebugMode(true);
      }
      if (window.location.search.includes("bakeExport=1")) {
        registerBakedExportHook();
      }
      setSheetFlags(resolveShotContentFlags(window.location.search));
    });
    const unsubVel = subscribeScroll(() => {
      if (isMobileCap) {
        const hv = scrollStore.isHighVelocity;
        setFastScroll((prev) => (prev === hv ? prev : hv));
      }
    });
    const onVis = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelAnimationFrame(raf);
      unsubVel();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [isMobileCap]);

  const handleCreated = async ({
    gl,
    scene,
    camera,
  }: {
    gl: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.Camera;
  }) => {
    updateLoadMilestone({ chunkLoaded: true });

    try {
      const ctx = gl.getContext();
      const canvas = gl.domElement;
      contextCleanupRef.current?.();
      const onLost = (e: Event) => {
        e.preventDefault();
        if (lossTimerRef.current !== null) window.clearTimeout(lossTimerRef.current);
        lossTimerRef.current = window.setTimeout(() => {
          reportWebGLFailure();
        }, 2200);
      };
      const onRestored = () => {
        if (lossTimerRef.current !== null) {
          window.clearTimeout(lossTimerRef.current);
          lossTimerRef.current = null;
        }
        clearWebGLFailure();
        setSceneKey((k) => k + 1);
      };
      canvas.addEventListener("webglcontextlost", onLost, false);
      canvas.addEventListener("webglcontextrestored", onRestored, false);
      contextCleanupRef.current = () => {
        canvas.removeEventListener("webglcontextlost", onLost, false);
        canvas.removeEventListener("webglcontextrestored", onRestored, false);
      };

      const ext = ctx.getExtension("WEBGL_debug_renderer_info");
      const vendor = String(ext ? ctx.getParameter(ext.UNMASKED_VENDOR_WEBGL) : ctx.getParameter(ctx.VENDOR));
      const renderer = String(ext ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER));
      perfRuntime.vendor = vendor;
      perfRuntime.renderer = renderer;
      perfRuntime.isSoftwareRenderer = /swiftshader|llvmpipe|software/i.test(renderer);
    } catch {}

    try {
      if (typeof gl.compileAsync === "function") {
        await gl.compileAsync(scene, camera);
      } else {
        gl.compile(scene, camera);
      }
    } catch {
      try {
        gl.compile(scene, camera);
      } catch {}
    }
    updateLoadMilestone({ shadersCompiled: true });

    // Pre-warm one offscreen frame each for Shot 01 and Shot 02 so first scroll frame cannot hitch
    try {
      const rt = new THREE.WebGLRenderTarget(64, 64);
      const warmCam = camera.clone() as THREE.PerspectiveCamera;
      const savedTarget = gl.getRenderTarget();

      for (const frac of [0, 0.14]) {
        const s = getShotState(frac);
        const solved = solveCameraFromFraming(s.framing, 1440, 900, {
          subjectYawY: s.subjectYawY,
          shakeOffset: [0, 0, 0],
        });
        warmCam.fov = solved.fov;
        warmCam.position.set(solved.cameraPos[0], solved.cameraPos[1], solved.cameraPos[2]);
        warmCam.lookAt(solved.target[0], solved.target[1], solved.target[2]);
        warmCam.updateMatrixWorld();
        warmCam.updateProjectionMatrix();
        gl.setRenderTarget(rt);
        gl.render(scene, warmCam);
      }

      gl.setRenderTarget(savedTarget);
      rt.dispose();
    } catch {}
    updateLoadMilestone({ warmFramesRendered: true });
  };

  return (
    <>
      <div
        className="fixed inset-0 z-0 pointer-events-none select-none"
        style={{ touchAction: "pan-y" }}
        aria-hidden="true"
      >
        <Canvas
          key={sceneKey}
          onCreated={handleCreated}
          dpr={isMobileCap ? (fastScroll ? [1, 1] : [1, Math.min(1.5, dpr)]) : [1, Math.min(1.75, dpr)]}
          frameloop={hidden ? "never" : calmMotion || isMobileCap ? "demand" : "always"}
          camera={{ position: [0.05, 5.2, 1.15], fov: 38, near: 0.1, far: 50 }}
          gl={{
            antialias: true,
            precision: isMobileCap ? "mediump" : "highp",
            powerPreference: "high-performance",
            toneMapping: THREE.NoToneMapping,
          }}
        >
          <PerformanceMonitor
            onDecline={() => setDpr(isMobileCap ? 1.0 : 1.1)}
            onIncline={() =>
              setDpr(
                isMobileCap
                  ? perfRuntime.activeTier >= 2 && !perfRuntime.thermalLocked
                    ? 1.5
                    : 1.25
                  : 1.65
              )
            }
          />
          <DemandModeInvalidator active={calmMotion || isMobileCap} />
          <CheckpointStackWorld
            debugMode={debugMode}
            isPortrait={isPortrait}
            shot06Enabled={sheetFlags.shot06}
            shot07Enabled={sheetFlags.shot07}
            shot08Enabled={sheetFlags.shot08}
            onHeroReady={onHeroReady}
          />
        </Canvas>
      </div>

      {/* ?debug=1 Projected Box3 & Stage Overlap Guard Overlay */}
      {debugMode && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[55] pointer-events-none"
        >
          <div
            id="apex-debug-stage-rect"
            className="fixed border border-dashed border-blue-600/60"
          />
          <div
            id="apex-debug-subject-box"
            className="fixed border-2 border-[#15803D]"
          />
        </div>
      )}
    </>
  );
}
