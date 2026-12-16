"use client";

import React, { useEffect, useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { SEMANTIC_TOKENS } from "../../lib/tokens";

export interface DependencyCordsProps {
  /** 0..1 progress drawing cords in dependency order (0->1, 1->2, 2->3, 3->4) */
  cordsProgress: number;
  blockPositions: [number, number, number][];
  blockScales: number[];
}

const SEGMENTS_PER_CORD = 18;
const CORD_INDICES = [0, 1, 2, 3] as const;

interface ComputedCord {
  drawCount: number;
  coords: Float32Array;
  showArrow: boolean;
  tip: [number, number, number];
  dirAngle: number;
}

/**
 * Physical ink dependency cords connecting Block[i] output peg -> Block[i+1] input socket
 * with conical arrowheads, drawn strictly in topological order.
 */
export function DependencyCords({
  cordsProgress,
  blockPositions,
  blockScales,
}: DependencyCordsProps) {
  const p = Math.max(0, Math.min(1, cordsProgress));

  const arrowGeo = useMemo(() => {
    const g = new THREE.ConeGeometry(0.032, 0.09, 8);
    g.rotateZ(-Math.PI / 2);
    return g;
  }, []);

  const lineGeos = useMemo(() => {
    return CORD_INDICES.map(() => {
      const g = new THREE.BufferGeometry();
      g.setAttribute(
        "position",
        new THREE.BufferAttribute(new Float32Array(SEGMENTS_PER_CORD * 6), 3)
      );
      g.setDrawRange(0, 0);
      return g;
    });
  }, []);

  useEffect(() => {
    return () => {
      arrowGeo.dispose();
      lineGeos.forEach((g) => g.dispose());
    };
  }, [arrowGeo, lineGeos]);

  const computedCords = useMemo<ComputedCord[]>(() => {
    if (p <= 0.01 || blockPositions.length < 5) {
      return [];
    }

    return CORD_INDICES.map((idx) => {
      const localP = Math.max(0, Math.min(1, (p - idx * 0.18) / 0.36));
      const coords = new Float32Array(SEGMENTS_PER_CORD * 6);
      if (localP <= 0.02) {
        return { drawCount: 0, coords, showArrow: false, tip: [0, 0, 0], dirAngle: 0 };
      }

      const aPos = blockPositions[idx];
      const bPos = blockPositions[idx + 1];
      const aHalfW = 0.52 * (blockScales[idx] ?? 0.62);
      const bHalfW = 0.52 * (blockScales[idx + 1] ?? 0.62);

      // Row 1 (idx 0, 1): Left -> Right (+X peg to -X socket)
      // Drop (idx 2): Block 3 +X peg arcs cleanly down to Block 4 +X side
      // Row 2 (idx 3): Right -> Left (Block 4 -X edge directly into Block 5 +X edge — no cross-through!)
      const startX = idx === 3 ? aPos[0] - aHalfW : aPos[0] + aHalfW;
      const endX = idx >= 2 ? bPos[0] + bHalfW : bPos[0] - bHalfW;

      const start = new THREE.Vector3(startX, aPos[1] + 0.11, aPos[2]);
      const end = new THREE.Vector3(endX, bPos[1] + 0.11, bPos[2]);
      const mid = start.clone().lerp(end, 0.5);
      mid.y += 0.16;
      if (idx === 2) mid.x += 0.24;

      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const pts = curve.getPoints(SEGMENTS_PER_CORD);
      const visSegs = Math.max(
        1,
        Math.min(SEGMENTS_PER_CORD, Math.round(localP * SEGMENTS_PER_CORD))
      );

      for (let i = 0; i < visSegs; i++) {
        coords[i * 6] = pts[i].x;
        coords[i * 6 + 1] = pts[i].y;
        coords[i * 6 + 2] = pts[i].z;
        coords[i * 6 + 3] = pts[i + 1].x;
        coords[i * 6 + 4] = pts[i + 1].y;
        coords[i * 6 + 5] = pts[i + 1].z;
      }

      const tip = pts[visSegs];
      const prev = pts[Math.max(0, visSegs - 1)];
      const dirAngle = Math.atan2(-(tip.z - prev.z), tip.x - prev.x);

      return {
        drawCount: visSegs * 2,
        coords,
        showArrow: localP >= 0.85,
        tip: [tip.x, tip.y, tip.z],
        dirAngle,
      };
    });
  }, [p, blockPositions, blockScales]);

  useLayoutEffect(() => {
    CORD_INDICES.forEach((idx) => {
      const g = lineGeos[idx];
      const c = computedCords[idx];
      if (!c || c.drawCount === 0) {
        g.setDrawRange(0, 0);
        return;
      }
      const attr = g.getAttribute("position") as THREE.BufferAttribute;
      (attr.array as Float32Array).set(c.coords);
      attr.needsUpdate = true;
      g.setDrawRange(0, c.drawCount);
    });
  }, [computedCords, lineGeos]);

  if (p <= 0.01 || blockPositions.length < 5) return null;

  return (
    <group>
      {CORD_INDICES.map((idx) => {
        const info = computedCords[idx];
        return (
          <group key={idx}>
            <lineSegments geometry={lineGeos[idx]}>
              <lineBasicMaterial color={SEMANTIC_TOKENS.cobalt.ink} />
            </lineSegments>
            {info?.showArrow && (
              <mesh geometry={arrowGeo} position={info.tip} rotation={[0, info.dirAngle, 0]}>
                <meshBasicMaterial color={SEMANTIC_TOKENS.cobalt.ink} toneMapped={false} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}
