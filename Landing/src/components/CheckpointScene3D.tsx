"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { damp, damp3 } from "maath/easing";
import * as THREE from "three";
import { getEffectiveProgress } from "../lib/scrollStore";
import { clamp01, getShotState, lerpNum } from "../lib/shots";
import {
  createSketchNodeMaterial,
  createSketchPaperMaterial,
  createWobblyInkMaterial,
} from "../lib/sketchMaterials";

const NODE_X = [-1.05, -0.52, 0.0, 0.52, 1.05] as const;

function CheckpointStackWorld() {
  const { camera } = useThree();
  const targetRef = useRef(new THREE.Vector3(0.2, 0.1, 0));
  const desiredCam = useRef(new THREE.Vector3(1.8, 3.6, 5.8));
  const desiredTarget = useRef(new THREE.Vector3(0.3, 0.1, 0));

  // Shared lightweight procedural geometries
  const sheetGeo = useMemo(() => new THREE.BoxGeometry(3.2, 0.022, 2.15, 6, 1, 4), []);
  const sheetEdgesGeo = useMemo(() => new THREE.EdgesGeometry(sheetGeo), [sheetGeo]);
  const nodeGeo = useMemo(() => new THREE.BoxGeometry(0.3, 0.24, 0.3, 2, 2, 2), []);
  const nodeEdgesGeo = useMemo(() => new THREE.EdgesGeometry(nodeGeo), [nodeGeo]);

  // Pen stroke polyline object wrapped cleanly via ref for React 19 lint rules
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

  // Materials owned by Three mesh refs (created once)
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

  // Scene node refs (only .current is mutated in useFrame)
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
    const dt = Math.min(delta, 0.05);
    const p = getEffectiveProgress();
    const s = getShotState(p);
    const { activeIndex, localProgress, easedProgress } = s;

    // 8fps stepped time boil (~8Hz discrete steps)
    const steppedTime = Math.floor(state.clock.elapsedTime * 8) / 8;

    // Update stepped wobble uniforms via mesh refs cleanly
    if (activeOutlineRef.current) {
      const mat = activeOutlineRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uStepTime.value = steppedTime;
    }

    // 1. Damped camera + deterministic Shot 05 2-frame shake impulse
    desiredCam.current.set(
      s.cameraPos[0] + s.shakeOffset[0],
      s.cameraPos[1] + s.shakeOffset[1],
      s.cameraPos[2] + s.shakeOffset[2]
    );
    desiredTarget.current.set(s.cameraTarget[0], s.cameraTarget[1], s.cameraTarget[2]);

    const camDamp = activeIndex === 4 && localProgress < 0.16 ? 0.04 : 0.135;
    damp3(camera.position, desiredCam.current, camDamp, dt);
    damp3(targetRef.current, desiredTarget.current, camDamp, dt);
    camera.lookAt(targetRef.current);

    if (camera instanceof THREE.PerspectiveCamera) {
      damp(camera, "fov", s.fov, 0.14, dt);
      camera.updateProjectionMatrix();
    }

    // 2. Pen draw-on perimeter + 5-node DAG spine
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
      // Micro 8fps hand jitter
      const jitterX = Math.sin(steppedTime * 11.3) * 0.007;
      const jitterY = Math.cos(steppedTime * 13.7) * 0.005;

      if (activeIndex === 0) {
        const ang = localProgress * Math.PI * 1.5;
        penRef.current.position.set(
          Math.cos(ang) * 1.25 + jitterX,
          0.32 + Math.sin(localProgress * Math.PI) * 0.12 + jitterY,
          Math.sin(ang) * 0.65
        );
        penRef.current.visible = true;
      } else if (activeIndex === 1) {
        penRef.current.position.set(
          lerpNum(NODE_X[0], NODE_X[4], clamp01(localProgress * 1.2)) + jitterX,
          0.36 + jitterY,
          0.08
        );
        penRef.current.visible = true;
      } else if (activeIndex <= 3) {
        penRef.current.position.set(1.42 + jitterX, 0.45 + jitterY, 0.72);
        penRef.current.visible = true;
      } else {
        penRef.current.position.set(2.15 + jitterX, 0.25, 0.95);
        penRef.current.visible = activeIndex < 6;
      }
    }

    // 3. Shot 03: Peeling copy sheet cycling smoothly 01..04 into side backup stack
    if (copySheetRef.current) {
      if (activeIndex === 2) {
        const cycle = localProgress * 3.99;
        const frac = cycle - Math.floor(cycle);
        const peelLift = Math.sin(frac * Math.PI) * 0.58;
        copySheetRef.current.visible = true;
        copySheetRef.current.position.set(
          lerpNum(0, -1.65, frac),
          0.045 + peelLift,
          lerpNum(0, -0.25, frac)
        );
        copySheetRef.current.rotation.set(
          0.05 * Math.sin(frac * Math.PI),
          -0.06 * frac,
          0.22 * Math.sin(frac * Math.PI)
        );
      } else if (activeIndex === 3 || activeIndex === 4) {
        copySheetRef.current.visible = true;
        copySheetRef.current.position.set(-1.65, -0.08, -0.25);
        copySheetRef.current.rotation.set(0, -0.06, 0);
      } else {
        copySheetRef.current.visible = false;
      }
    }

    // 4. Shot 02 -> 06: 5 DAG Nodes (extrude, ink crosshatch black/crimson, cloud tether lift)
    let cloudLift = 0;
    if (activeIndex === 3) {
      cloudLift = lerpNum(0, 0.92, clamp01(localProgress * 1.35));
    } else if (activeIndex === 4) {
      cloudLift = lerpNum(0.92, 0, clamp01(localProgress * 2.8));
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

    // Cloud vertical ink tethers (N2 & N3)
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

    // 5. Fragment shader uBleed driven directly from Shot 05 / Shot 06 scroll progress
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

    // 6. Shot 06 reversible tear & restore transition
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
          lerpNum(-1.55, 0, smooth),
          lerpNum(-0.14, 0.03, smooth) + arcY,
          lerpNum(-0.22, 0, smooth)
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

    // 7. Archive Stack fan out (Shot 07) & settle back to clean desk (Shot 08)
    if (stackGroupRef.current) {
      let fanT = 0;
      if (activeIndex === 6) fanT = easedProgress;
      else if (activeIndex === 7) fanT = 1 - easedProgress;

      stackGroupRef.current.children.forEach((child, idx) => {
        const offset = idx - 2;
        const spreadX = offset * 0.84 * fanT;
        const spreadZ = Math.abs(offset) * 0.14 * fanT;
        const restY = -0.14 + idx * 0.028;
        const fanY = -0.02 + idx * 0.018;
        child.position.set(spreadX, lerpNum(restY, fanY, fanT), spreadZ);
        child.rotation.set(0, -offset * 0.18 * fanT + (1 - fanT) * (offset * 0.012), 0);
      });
    }
  });

  return (
    <>
      <color attach="background" args={["#F4F1EA"]} />

      {/* Warm Paper Desk Plane + Architectural Pencil Grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.22, 0]}>
        <planeGeometry args={[32, 32]} />
        <meshBasicMaterial color="#EAE5DA" />
      </mesh>
      <gridHelper args={[24, 36, "#DFDAD0", "#E5E0D5"]} position={[0, -0.215, 0]} />

      {/* Hatched Ink Stack Shadow Blot Under Sheet Stack */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.14, -0.205, 0.12]}>
        <planeGeometry args={[3.4, 2.3]} />
        <meshBasicMaterial color="#111111" transparent opacity={0.075} />
      </mesh>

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

      {/* Primary Active Top Sheet (renders organic noise uBleed in Shot 05, tears & drops in Shot 06) */}
      <group ref={activeSheetGroupRef} position={[0, 0.03, 0]}>
        <mesh ref={activeSheetMeshRef} geometry={sheetGeo} material={activePaperMat} />
        <lineSegments ref={activeOutlineRef} geometry={sheetEdgesGeo} material={wobbleOutlineMat} />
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

      {/* 5 Extruded Paper-Block DAG Nodes with Ballpoint Crosshatch Shading & 8fps Outlines */}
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
      <group ref={penRef} position={[1.45, 0.45, 0.65]} rotation={[0.25, 0.1, -0.52]}>
        <mesh position={[0, 0.55, 0]}>
          <cylinderGeometry args={[0.04, 0.052, 1.15, 10]} />
          <meshBasicMaterial color="#111111" />
        </mesh>
        <mesh position={[0, -0.02, 0]}>
          <cylinderGeometry args={[0.048, 0.042, 0.12, 10]} />
          <meshBasicMaterial color="#B91C2E" />
        </mesh>
        <mesh position={[0, -0.17, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.042, 0.22, 8]} />
          <meshBasicMaterial color="#33373E" />
        </mesh>
      </group>
    </>
  );
}

export default function CheckpointCanvas() {
  const [dpr, setDpr] = useState(1.5);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const onVis = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none select-none"
      aria-hidden="true"
    >
      <Canvas
        dpr={[1, Math.min(1.75, dpr)]}
        frameloop={hidden ? "never" : "always"}
        camera={{ position: [1.8, 3.6, 5.8], fov: 38, near: 0.1, far: 50 }}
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
        <CheckpointStackWorld />
      </Canvas>
    </div>
  );
}
