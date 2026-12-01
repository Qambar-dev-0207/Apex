"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { useReducedMotion } from "motion/react";

interface BenchmarkRadar3DProps {
  selectedPillarIndex: number; // 0: Speed, 1: Quality, 2: Integrity, 3: Retrieval
}

const PILLAR_VERTICES: [number, number, number][] = [
  [0, 1.85, 0.2],       // Speed (Top)
  [1.75, -0.4, 0.8],    // Quality (Right front)
  [-1.75, -0.4, 0.8],   // Integrity (Left front)
  [0, -0.85, -1.75],    // Retrieval (Back base)
];

const PILLAR_COLORS = [
  0xff4a16, // Speed (Orange)
  0xe9d0ad, // Quality (Pearl)
  0x10b981, // Integrity (Emerald)
  0x38bdf8, // Retrieval (Sky)
];

export default function BenchmarkRadar3D({ selectedPillarIndex }: BenchmarkRadar3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const shouldReduceMotion = useReducedMotion();

  const selectedIndexRef = useRef(selectedPillarIndex);
  useEffect(() => {
    selectedIndexRef.current = selectedPillarIndex;
  }, [selectedPillarIndex]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 320;
    const height = container.clientHeight || 260;

    // SCENE & CAMERA
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x07090b, 0.045);
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(0, 0.4, 6.2);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.25;
      container.appendChild(renderer.domElement);
    } catch {
      return;
    }

    // LIGHTS
    const ambientLight = new THREE.AmbientLight(0x9aafbd, 1.05);
    scene.add(ambientLight);

    const pointLight = new THREE.PointLight(0xff4a16, 4, 12);
    pointLight.position.set(2, 3, 4);
    scene.add(pointLight);
    const coolLight = new THREE.PointLight(0x38bdf8, 2.2, 12);
    coolLight.position.set(-3, -1, -3);
    scene.add(coolLight);

    // ROOT POLYHEDRON GROUP
    const radarGroup = new THREE.Group();
    scene.add(radarGroup);

    const orbit = new THREE.Mesh(
      new THREE.TorusGeometry(2.7, 0.008, 8, 120),
      new THREE.MeshBasicMaterial({ color: 0x83929c, transparent: true, opacity: 0.35 })
    );
    orbit.rotation.x = Math.PI / 2.7;
    radarGroup.add(orbit);
    const orbitInner = new THREE.Mesh(
      new THREE.TorusGeometry(2.25, 0.006, 8, 120),
      new THREE.MeshBasicMaterial({ color: 0xff4a16, transparent: true, opacity: 0.22 })
    );
    orbitInner.rotation.set(0.8, 0.3, 0.4);
    radarGroup.add(orbitInner);

    // 1. Tetrahedral Solid Faces
    const vertices = new Float32Array([
      // Face 0: Top, Right, Left
      ...PILLAR_VERTICES[0], ...PILLAR_VERTICES[1], ...PILLAR_VERTICES[2],
      // Face 1: Top, Left, Back
      ...PILLAR_VERTICES[0], ...PILLAR_VERTICES[2], ...PILLAR_VERTICES[3],
      // Face 2: Top, Back, Right
      ...PILLAR_VERTICES[0], ...PILLAR_VERTICES[3], ...PILLAR_VERTICES[1],
      // Face 3: Bottom Base (Right, Back, Left)
      ...PILLAR_VERTICES[1], ...PILLAR_VERTICES[3], ...PILLAR_VERTICES[2],
    ]);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
    geom.computeVertexNormals();

    const faceMat = new THREE.MeshStandardMaterial({
      color: 0x181e26,
      roughness: 0.2,
      metalness: 0.8,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
    });
    const solidMesh = new THREE.Mesh(geom, faceMat);
    radarGroup.add(solidMesh);

    // 2. Wireframe Outlines
    const wireMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.58,
    });
    const wireGeo = new THREE.WireframeGeometry(geom);
    const wireMesh = new THREE.LineSegments(wireGeo, wireMat);
    radarGroup.add(wireMesh);

    // 3. Center Origin Anchor & Axis lines
    const originGeo = new THREE.SphereGeometry(0.08, 16, 16);
    const originMat = new THREE.MeshBasicMaterial({ color: 0x737575 });
    const originMesh = new THREE.Mesh(originGeo, originMat);
    radarGroup.add(originMesh);

    PILLAR_VERTICES.forEach((vert) => {
      const axisPts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(...vert)];
      const axisLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(axisPts),
        new THREE.LineDashedMaterial({ color: 0x4a5568, opacity: 0.4, transparent: true, dashSize: 0.1, gapSize: 0.08 })
      );
      axisLine.computeLineDistances();
      radarGroup.add(axisLine);
    });

    // 4. Vertex Markers
    const vertexMeshes: THREE.Mesh[] = [];
    const markerGeo = new THREE.SphereGeometry(0.18, 28, 28);

    PILLAR_VERTICES.forEach((vert, idx) => {
      const mat = new THREE.MeshStandardMaterial({
        color: PILLAR_COLORS[idx],
        emissive: PILLAR_COLORS[idx],
        emissiveIntensity: 1.05,
        roughness: 0.14,
        metalness: 0.28,
      });
      const marker = new THREE.Mesh(markerGeo, mat);
      marker.position.set(...vert);
      radarGroup.add(marker);
      vertexMeshes.push(marker);

      // Outer orbit halo ring
      const haloGeo = new THREE.RingGeometry(0.24, 0.29, 24);
      const haloMat = new THREE.MeshBasicMaterial({
        color: PILLAR_COLORS[idx],
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.5,
      });
      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      haloMesh.lookAt(camera.position);
      marker.add(haloMesh);
    });

    // Orbit coordinates per selected pillar
    const targetRotations = [
      { x: 0.1, y: 0 },              // Pillar 0 (Speed: Top Front)
      { x: 0.25, y: -Math.PI / 3 },   // Pillar 1 (Quality: Right Front)
      { x: 0.25, y: Math.PI / 3 },    // Pillar 2 (Integrity: Left Front)
      { x: -0.3, y: Math.PI },        // Pillar 3 (Retrieval: Back)
    ];

    let currentRotX = 0;
    let currentRotY = 0;
    let clock = new THREE.Clock();
    let animId: number;

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const elapsedTime = clock.getElapsedTime();
      const sIdx = selectedIndexRef.current;
      const target = targetRotations[sIdx] || targetRotations[0];

      // Smooth interpolation to target orientation
      const ease = 0.05;
      currentRotX += (target.x - currentRotX) * ease;
      currentRotY += (target.y - currentRotY) * ease;

      // Subtle breathing motion
      const wobble = shouldReduceMotion ? 0 : Math.sin(elapsedTime * 1.8) * 0.05;
      radarGroup.rotation.x = currentRotX + wobble;
      radarGroup.rotation.y = currentRotY;

      // Pulse selected vertex
      vertexMeshes.forEach((mesh, idx) => {
        if (idx === sIdx) {
          const pulse = shouldReduceMotion ? 1.2 : 1.35 + Math.sin(elapsedTime * 5) * 0.2;
          mesh.scale.set(pulse, pulse, pulse);
          (mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.0;
        } else {
          mesh.scale.set(1.0, 1.0, 1.0);
          (mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.3;
        }
      });

      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!container || !renderer || !camera) return;
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 260;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      renderer.dispose();
      if (renderer.domElement.parentElement) {
        renderer.domElement.parentElement.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-[250px] sm:h-[290px] flex items-center justify-center overflow-hidden rounded-2xl bg-[radial-gradient(ellipse_at_50%_48%,rgba(255,74,22,.12),transparent_48%),linear-gradient(145deg,#0d1217,#07090b_70%)] border border-white/[0.1] shadow-[inset_0_1px_0_rgba(255,255,255,.06),0_18px_50px_rgba(0,0,0,.3)]">
      <div className="absolute inset-0 opacity-[0.14] pointer-events-none" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.12) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.12) 1px, transparent 1px)", backgroundSize: "32px 32px", maskImage: "radial-gradient(ellipse at center, black, transparent 75%)" }} />
      {/* 3D Canvas Mount */}
      <div ref={mountRef} className="w-full h-full" />

      {/* 3D HUD overlay badges */}
      <div className="absolute top-3 left-3 flex items-center gap-2 font-code text-[9px] tracking-[0.14em] text-[#aab4bb] uppercase bg-[#090c10]/65 border border-white/[0.08] rounded-full px-2.5 py-1.5 backdrop-blur-md">
        <span className="w-1.5 h-1.5 rounded-full bg-[#FF7040] shadow-[0_0_9px_#FF4A16]" />
        <span>3D BENCHMARK RADAR</span>
      </div>

      <div className="absolute bottom-3 right-3 font-code text-[8px] tracking-[0.12em] text-[#a0aab1] uppercase bg-[#090c10]/65 border border-white/[0.08] rounded-full px-2.5 py-1.5 backdrop-blur-md">
        TOPOLOGY: TETRAHEDRAL MANIFOLD
      </div>
    </div>
  );
}
