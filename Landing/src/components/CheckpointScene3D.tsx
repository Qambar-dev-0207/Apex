"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { damp, damp3 } from "maath/easing";
import * as THREE from "three";
import { getEffectiveProgress, scrollStore } from "../lib/scrollStore";
import { getStageRect } from "../lib/stageStore";

function scrollStoreDebugActive(): boolean {
  return scrollStore.debugOverride !== null;
}
import { clamp01, getShotState, lerpNum } from "../lib/shots";
import {
  createSketchNodeMaterial,
  createSketchPaperMaterial,
  createWobblyInkMaterial,
} from "../lib/sketchMaterials";
import HeroSheetSurface, { heroSheetRuntime } from "./HeroSheetSurface";

const NODE_X = [-1.05, -0.52, 0.0, 0.52, 1.05] as const;

interface ProjectedRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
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
  onHeroReady,
}: {
  debugMode: boolean;
  onHeroReady?: () => void;
}) {
  const { size } = useThree();
  const targetRef = useRef(new THREE.Vector3(0.3, 0.02, 0.05));
  const baseCamRef = useRef(new THREE.Vector3(0.34, 5.28, 1.16));
  const desiredCam = useRef(new THREE.Vector3(0.34, 5.28, 1.16));
  const desiredTarget = useRef(new THREE.Vector3(0.3, 0.02, 0.05));
  const heroInnerBox = useMemo(() => new THREE.Box3(), []);
  const penWorldBox = useMemo(() => new THREE.Box3(), []);
  const stackEdgeBoxA = useMemo(() => new THREE.Box3(), []);
  const stackEdgeBoxB = useMemo(() => new THREE.Box3(), []);
  const worldBoxPt = useMemo(() => new THREE.Vector3(), []);

  const stageDampRef = useRef({ left: 600, top: 90, width: 720, height: 640 });
  const stageInitializedRef = useRef(false);
  const lastSizeRef = useRef({ w: 0, h: 0 });
  const fitScaleRef = useRef(1.0);
  const lastLoggedOverlapRef = useRef(false);

  const scratchBox = useMemo(() => new THREE.Box3(), []);
  const childBox = useMemo(() => new THREE.Box3(), []);
  const scratchVec = useMemo(() => new THREE.Vector3(), []);
  const scratchDir = useMemo(() => new THREE.Vector3(), []);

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
  ]);

  useFrame((state, delta) => {
    const camera = state.camera;
    const dt = Math.min(delta, 0.05);
    const p = getEffectiveProgress();
    const s = getShotState(p);
    const { activeIndex, localProgress, easedProgress } = s;

    const steppedTime = Math.floor(state.clock.elapsedTime * 8) / 8;

    if (activeOutlineRef.current) {
      const mat = activeOutlineRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uStepTime.value = steppedTime;
    }

    // --- 1. Update Subject Geometries Purely From Scroll Progress ---
    let drawCount = 0;
    if (activeIndex === 0) {
      drawCount = Math.round(clamp01(localProgress * 1.4) * 5);
    } else if (activeIndex === 1) {
      drawCount = 5 + Math.round(clamp01(localProgress * 1.35) * 5);
    } else if (activeIndex >= 2 && activeIndex <= 5) {
      drawCount = 10;
    } else {
      drawCount = 5;
    }
    if (penLineRef.current) {
      penLineRef.current.geometry.setDrawRange(0, Math.min(10, drawCount));
    }

    if (penRef.current) {
      const jitterX = Math.sin(steppedTime * 11.3) * 0.006;
      const jitterY = Math.cos(steppedTime * 13.7) * 0.005;

      if (activeIndex === 0) {
        if (heroSheetRuntime.underlineActive) {
          // Momentarily glide nib to draw the red underline stroke under "Undoes", then park right
          const uT = heroSheetRuntime.underlineProgress;
          const xDraw = lerpNum(-1.34, -1.34 + heroSheetRuntime.undoesWidth, uT);
          penRef.current.position.set(xDraw + jitterX, 0.25 + jitterY, -0.25);
        } else {
          // Rest pen cleanly to the right of the sheet (outside sheet text/controls bounds)
          const moveT = clamp01((localProgress - 0.55) / 0.45);
          penRef.current.position.set(
            lerpNum(2.08, 1.38, moveT) + jitterX,
            lerpNum(0.26, 0.34, moveT) + jitterY,
            lerpNum(0.18, 0.08, moveT)
          );
        }
        penRef.current.visible = true;
      } else if (activeIndex === 1) {
        penRef.current.position.set(
          lerpNum(NODE_X[0], NODE_X[4], clamp01(localProgress * 1.2)) + jitterX,
          0.34 + jitterY,
          0.08
        );
        penRef.current.visible = true;
      } else if (activeIndex <= 3) {
        penRef.current.position.set(1.25 + jitterX, 0.4 + jitterY, 0.65);
        penRef.current.visible = true;
      } else {
        penRef.current.position.set(1.45 + jitterX, 0.25, 0.78);
        penRef.current.visible = activeIndex < 6;
      }
    }

    if (copySheetRef.current) {
      if (activeIndex === 2) {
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
      const showNodes = activeIndex >= 1 && activeIndex <= 5;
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
      tether1Ref.current.visible = cloudLift > 0.02;
      tether1Ref.current.scale.set(1, Math.max(0.01, cloudLift), 1);
      tether1Ref.current.position.set(NODE_X[1], 0.03 + cloudLift * 0.5, 0);
    }
    if (tether2Ref.current) {
      tether2Ref.current.visible = cloudLift > 0.02;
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
      if (activeIndex === 5) {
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
      if (activeIndex === 5) {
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
        restoreSheetRef.current.visible = activeIndex === 7 ? localProgress > 0.65 : false;
        restoreSheetRef.current.position.set(0, 0.03, 0);
        restoreSheetRef.current.rotation.set(0, 0, 0);
      } else {
        restoreSheetRef.current.visible = false;
      }
    }

    if (stackGroupRef.current) {
      let fanT = 0;
      if (activeIndex === 6) fanT = easedProgress;
      else if (activeIndex === 7) fanT = 1 - easedProgress;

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
      if (activeIndex === 0) {
        const yawBlend = clamp01((localProgress - 0.45) / 0.45);
        subjectGroupRef.current.rotation.y = lerpNum(-0.1047, 0, yawBlend);
      } else {
        subjectGroupRef.current.rotation.y = 0;
      }
    }

    // --- 2. Measure Subject Box3 & Fit Camera Projection Strictly Into Active [data-stage] ---
    scratchBox.makeEmpty();
    if (subjectGroupRef.current) {
      subjectGroupRef.current.updateMatrixWorld(true);
      subjectGroupRef.current.children.forEach((child) => {
        if (!child.visible) return;
        // Ignore falling torn sheet below desk floor so camera stays locked on clean desk stack
        if (child === activeSheetGroupRef.current && child.position.y < -0.25) return;
        childBox.setFromObject(child);
        if (!childBox.isEmpty()) {
          scratchBox.union(childBox);
        }
      });
    }
    if (scratchBox.isEmpty()) {
      scratchBox.set(new THREE.Vector3(-1.6, -0.2, -1.1), new THREE.Vector3(1.6, 0.5, 1.1));
    }

    const stageRect = getStageRect(activeIndex);
    const isDebugJump = scrollStoreDebugActive();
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
    const sh = Math.max(80, stageDampRef.current.height);
    const stageCx = stageDampRef.current.left + sw * 0.5;
    const stageCy = stageDampRef.current.top + sh * 0.5;

    desiredCam.current.set(
      s.cameraPos[0] + s.shakeOffset[0],
      s.cameraPos[1] + s.shakeOffset[1],
      s.cameraPos[2] + s.shakeOffset[2]
    );
    desiredTarget.current.set(s.cameraTarget[0], s.cameraTarget[1], s.cameraTarget[2]);

    if (isDebugJump) {
      baseCamRef.current.copy(desiredCam.current);
      targetRef.current.copy(desiredTarget.current);
    } else {
      const camDamp = activeIndex === 4 && localProgress < 0.16 ? 0.04 : 0.12;
      damp3(baseCamRef.current, desiredCam.current, camDamp, dt);
      damp3(targetRef.current, desiredTarget.current, camDamp, dt);
    }

    if (camera instanceof THREE.PerspectiveCamera) {
      if (isDebugJump) {
        camera.fov = s.fov;
      } else {
        damp(camera, "fov", s.fov, 0.12, dt);
      }

      // 2-step perspective convergence so Box3 fits cleanly inside ~82% of [data-stage]
      const targetFillW = sw * 0.82;
      const targetFillH = sh * 0.82;

      camera.clearViewOffset();
      camera.position.copy(baseCamRef.current);
      camera.lookAt(targetRef.current);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();

      const rawProj = projectBoxToScreen(scratchBox, camera, size.width, size.height, scratchVec);
      let fitScale = THREE.MathUtils.clamp(
        Math.max(rawProj.width / targetFillW, rawProj.height / targetFillH),
        0.78,
        5.0
      );

      scratchDir.copy(baseCamRef.current).sub(targetRef.current);
      camera.position.copy(targetRef.current).addScaledVector(scratchDir, fitScale);
      camera.lookAt(targetRef.current);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();

      // Refine once for close-range perspective non-linearity
      const pass2Proj = projectBoxToScreen(scratchBox, camera, size.width, size.height, scratchVec);
      const residual = Math.max(pass2Proj.width / targetFillW, pass2Proj.height / targetFillH);
      if (residual > 1.005) {
        fitScale = THREE.MathUtils.clamp(fitScale * residual, 0.78, 5.0);
      }

      fitScaleRef.current = isDebugJump
        ? fitScale
        : THREE.MathUtils.damp(fitScaleRef.current, fitScale, 14, dt);

      camera.position.copy(targetRef.current).addScaledVector(scratchDir, fitScaleRef.current);
      camera.lookAt(targetRef.current);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();

      // Measure final centered projection center & shift setViewOffset so subjectBox center === stage center
      const fittedProj = projectBoxToScreen(scratchBox, camera, size.width, size.height, scratchVec);
      const fittedCx = (fittedProj.left + fittedProj.right) * 0.5;
      const fittedCy = (fittedProj.top + fittedProj.bottom) * 0.5;

      const shiftX = fittedCx - stageCx;
      const shiftY = fittedCy - stageCy;

      // In Shot 01 (localProgress <= 0.45), bypass [data-stage] offset/shrink so the top sheet frames at ~60% viewport width
      const stageBlend = activeIndex === 0 ? clamp01((localProgress - 0.45) / 0.5) : 1.0;

      if (stageBlend < 0.999) {
        const blendedScale = lerpNum(1.0, fitScaleRef.current, stageBlend);
        camera.position.copy(targetRef.current).addScaledVector(scratchDir, blendedScale);
        camera.lookAt(targetRef.current);
        camera.updateMatrixWorld();
        camera.updateProjectionMatrix();
        camera.setViewOffset(
          size.width,
          size.height,
          shiftX * stageBlend,
          shiftY * stageBlend,
          size.width,
          size.height
        );
      } else {
        camera.setViewOffset(size.width, size.height, shiftX, shiftY, size.width, size.height);
      }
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
      (debugMode || (window as unknown as { __APEX_RUN_OVERLAP_CHECK__?: boolean }).__APEX_RUN_OVERLAP_CHECK__)
    ) {
      const finalBox = projectBoxToScreen(scratchBox, camera, size.width, size.height, scratchVec);
      const cardEls = document.querySelectorAll<HTMLElement>("[data-card]");
      const hitRects: ProjectedRect[] = [];
      let anyOverlap = false;

      cardEls.forEach((el) => {
        if (el.closest("[aria-hidden='true']")) return;
        const cs = getComputedStyle(el);
        if (cs.opacity === "0" || cs.visibility === "hidden") return;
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
          <HeroSheetSurface sheetGroupRef={activeSheetGroupRef} onReady={onHeroReady ?? (() => {})} />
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

        {/* Minimal Technical Fountain Pen */}
        <group ref={penRef} position={[1.25, 0.4, 0.65]} rotation={[0.25, 0.1, -0.52]}>
          <mesh position={[0, 0.55, 0]}>
            <cylinderGeometry args={[0.04, 0.052, 1.0, 10]} />
            <meshBasicMaterial color="#111111" />
          </mesh>
          <mesh position={[0, -0.02, 0]}>
            <cylinderGeometry args={[0.048, 0.042, 0.12, 10]} />
            <meshBasicMaterial color="#B91C2E" />
          </mesh>
          <mesh position={[0, -0.17, 0]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.042, 0.2, 8]} />
            <meshBasicMaterial color="#33373E" />
          </mesh>
        </group>
      </group>
    </>
  );
}

export default function CheckpointCanvas({ onHeroReady }: { onHeroReady?: () => void }) {
  const [dpr, setDpr] = useState(1.5);
  const [hidden, setHidden] = useState(false);
  const [debugMode, setDebugMode] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      if (window.location.search.includes("debug=1")) {
        setDebugMode(true);
      }
    });
    const onVis = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return (
    <>
      <div
        className="fixed inset-0 z-0 pointer-events-none select-none"
        aria-hidden="true"
      >
        <Canvas
          dpr={[1, Math.min(1.75, dpr)]}
          frameloop={hidden ? "never" : "always"}
          camera={{ position: [0.34, 5.28, 1.16], fov: 38, near: 0.1, far: 50 }}
          gl={{
            antialias: true,
            powerPreference: "high-performance",
            toneMapping: THREE.NoToneMapping,
          }}
        >
          <PerformanceMonitor
            onDecline={() => setDpr(1.1)}
            onIncline={() => setDpr(1.65)}
          />
          <CheckpointStackWorld debugMode={debugMode} onHeroReady={onHeroReady} />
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
