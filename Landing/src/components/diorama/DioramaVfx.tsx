"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { getMotionMode } from "../../lib/motionMode";
import { getPerfFlags, perfRuntime } from "../../lib/perfFlags";
import { getEffectiveProgress, scrollStore } from "../../lib/scrollStore";
import { SEMANTIC_TOKENS } from "../../lib/tokens";

export type InkBurstVariant = "fail" | "pass" | "pin";

const BURST_SEEDS = [
  { ang: 0.18, r: 0.56, sz: 0.042 },
  { ang: 0.92, r: 0.68, sz: 0.032 },
  { ang: 1.74, r: 0.52, sz: 0.048 },
  { ang: 2.48, r: 0.72, sz: 0.028 },
  { ang: 3.31, r: 0.6, sz: 0.038 },
  { ang: 4.12, r: 0.66, sz: 0.034 },
  { ang: 4.98, r: 0.5, sz: 0.045 },
  { ang: 5.72, r: 0.74, sz: 0.026 },
] as const;

/**
 * Pure deterministic ink-on-paper radial droplet + starburst ring effect.
 * Red ink (#B91C2E) strictly for failures; dark ink (#151B28) for pins & verified passes.
 */
export function InkBurstVfx({
  variant,
  progress = 1,
  position = [0, 0.25, 0],
  scale = 1,
}: {
  variant: InkBurstVariant;
  /** 0..1 expansion phase */
  progress?: number;
  position?: [number, number, number];
  scale?: number;
}) {
  const p = Math.max(0, Math.min(1, progress));
  const color =
    variant === "fail"
      ? SEMANTIC_TOKENS.red.ink
      : variant === "pass"
        ? SEMANTIC_TOKENS.green.ink
        : SEMANTIC_TOKENS.amber.textSafe;
  const ringOpacity = p <= 0.01 ? 0 : Math.max(0.18, 0.92 - p * 0.68);
  const ringScale = 0.45 + p * 0.75;

  const { rayGeo, ringGeo } = useMemo(() => {
    const pts: number[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.12;
      const r0 = 0.34;
      const r1 = 0.48 + (i % 2) * 0.1;
      pts.push(Math.cos(a) * r0, 0.02, Math.sin(a) * r0);
      pts.push(Math.cos(a) * r1, 0.02, Math.sin(a) * r1);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));

    const rPts: number[] = [];
    const segs = 28;
    for (let i = 0; i <= segs; i++) {
      const t = (i / segs) * Math.PI * 2;
      const w = 1 + Math.sin(t * 5) * 0.04;
      rPts.push(Math.cos(t) * 0.56 * w, 0.015, Math.sin(t) * 0.56 * w);
    }
    const circ = new THREE.BufferGeometry();
    circ.setAttribute("position", new THREE.Float32BufferAttribute(rPts, 3));
    return { rayGeo: rg, ringGeo: circ };
  }, []);

  useEffect(() => {
    return () => {
      rayGeo.dispose();
      ringGeo.dispose();
    };
  }, [rayGeo, ringGeo]);

  if (p <= 0.01 || getPerfFlags().off.ink) return null;

  return (
    <group position={position} scale={scale}>
      {/* Wobbly Ink Expansion Ring */}
      <lineLoop geometry={ringGeo} scale={[ringScale, 1, ringScale]}>
        <lineBasicMaterial color={color} transparent opacity={ringOpacity * 0.72} />
      </lineLoop>

      {/* Crisp Pen Impact Ticks */}
      <lineSegments geometry={rayGeo} scale={[0.7 + p * 0.55, 1, 0.7 + p * 0.55]}>
        <lineBasicMaterial color={color} transparent opacity={ringOpacity} />
      </lineSegments>

      {/* Satellite Ink Droplets */}
      {BURST_SEEDS.map((d, i) => {
        const dist = d.r * (0.35 + p * 0.72);
        return (
          <mesh
            key={i}
            position={[Math.cos(d.ang) * dist, 0.02, Math.sin(d.ang) * dist]}
            rotation={[-Math.PI / 2, 0, d.ang]}
          >
            <circleGeometry args={[d.sz * (1 - p * 0.25), 10]} />
            <meshBasicMaterial color={color} transparent opacity={ringOpacity} toneMapped={false} />
          </mesh>
        );
      })}
    </group>
  );
}

/**
 * Stepped (~10fps stop-motion) tiny charcoal/paper dust flecks around cloud lift or extraction zones.
 */
export function PaperDustVfx({
  active = true,
  spreadX = 0.85,
  height = 0.9,
  color = "#525760",
  position = [0, 0.1, 0],
}: {
  active?: boolean;
  spreadX?: number;
  height?: number;
  color?: string;
  position?: [number, number, number];
}) {
  const pointsRef = useRef<THREE.Points>(null);

  const { geo, basePositions } = useMemo(() => {
    const count = 16;
    const arr = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const x = (((i * 73 + 17) % 97) / 97 - 0.5) * spreadX * 2;
      const y = (((i * 41 + 9) % 89) / 89) * height;
      const z = (((i * 59 + 23) % 83) / 83 - 0.5) * 0.9;
      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
      base[i * 3] = x;
      base[i * 3 + 1] = y;
      base[i * 3 + 2] = z;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    return { geo: g, basePositions: base };
  }, [spreadX, height]);

  useEffect(() => () => geo.dispose(), [geo]);

  useFrame(({ clock }) => {
    if (
      !active ||
      !pointsRef.current ||
      perfRuntime.activeTier <= 1 ||
      perfRuntime.isMobileTiered ||
      getMotionMode().calmMotion
    ) {
      return;
    }
    // Quantized 10fps stop-motion step so motion matches hand-drawn line boil; pure-p during debug scrubbing
    const rawT =
      scrollStore.debugOverride !== null ? getEffectiveProgress() * 24 : clock.getElapsedTime();
    const t = Math.floor(rawT * 10) / 10;
    const attr = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < attr.count; i++) {
      const bx = basePositions[i * 3];
      const by = basePositions[i * 3 + 1];
      const bz = basePositions[i * 3 + 2];
      attr.setXYZ(
        i,
        bx + Math.sin(t * 1.4 + i) * 0.04,
        (by + t * 0.14 + i * 0.07) % Math.max(0.25, height),
        bz + Math.cos(t * 1.2 + i * 1.7) * 0.03
      );
    }
    attr.needsUpdate = true;
  });

  if (
    !active ||
    getPerfFlags().off.dust ||
    perfRuntime.activeTier <= 1 ||
    perfRuntime.isMobileTiered ||
    getMotionMode().calmMotion
  ) {
    return null;
  }

  return (
    <points ref={pointsRef} geometry={geo} position={position}>
      <pointsMaterial color={color} size={0.032} transparent opacity={0.48} sizeAttenuation />
    </points>
  );
}

/**
 * Dashed ink arc + flutter wisps tracing shutil.copy2() extraction from slot 03.
 */
export function CopyArcTrailVfx({
  progress = 0,
  start = [-0.08, 0.36, -0.02] as [number, number, number],
  end = [0.95, 0.56, -0.04] as [number, number, number],
  peakHeight = 0.22,
  color = SEMANTIC_TOKENS.amber.textSafe,
}: {
  progress: number;
  start?: [number, number, number];
  end?: [number, number, number];
  peakHeight?: number;
  color?: string;
}) {
  const p = Math.max(0, Math.min(1, progress));

  const arcGeo = useMemo(() => {
    const segs = 24;
    const pts: number[] = [];
    const dists: number[] = [];
    let acc = 0;
    for (let i = 0; i < segs; i++) {
      const u0 = i / segs;
      const u1 = (i + 1) / segs;
      const x0 = start[0] + (end[0] - start[0]) * u0;
      const y0 = start[1] + (end[1] - start[1]) * u0 + Math.sin(u0 * Math.PI) * peakHeight;
      const z0 = start[2] + (end[2] - start[2]) * u0;
      const x1 = start[0] + (end[0] - start[0]) * u1;
      const y1 = start[1] + (end[1] - start[1]) * u1 + Math.sin(u1 * Math.PI) * peakHeight;
      const z1 = start[2] + (end[2] - start[2]) * u1;
      pts.push(x0, y0, z0, x1, y1, z1);
      dists.push(acc);
      acc += Math.hypot(x1 - x0, y1 - y0, z1 - z0);
      dists.push(acc);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    g.setAttribute("lineDistance", new THREE.Float32BufferAttribute(dists, 1));
    return g;
  }, [start, end, peakHeight]);

  useEffect(() => () => arcGeo.dispose(), [arcGeo]);

  if (p <= 0.02) return null;

  return (
    <group>
      <lineSegments geometry={arcGeo}>
        <lineDashedMaterial
          color={color}
          dashSize={0.07}
          gapSize={0.05}
          transparent
          opacity={Math.min(0.85, p * 1.4)}
        />
      </lineSegments>
      {/* Trailing paper-slip ink beads along completed fraction */}
      {[0.28, 0.55, 0.8].map((frac, idx) => {
        if (p < frac) return null;
        const bx = start[0] + (end[0] - start[0]) * frac;
        const by =
          start[1] + (end[1] - start[1]) * frac + Math.sin(frac * Math.PI) * peakHeight;
        const bz = start[2] + (end[2] - start[2]) * frac;
        return (
          <mesh key={idx} position={[bx, by, bz]}>
            <sphereGeometry args={[0.022, 8, 8]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
        );
      })}
    </group>
  );
}
