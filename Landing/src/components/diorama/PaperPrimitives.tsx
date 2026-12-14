"use client";

import React, { useEffect, useMemo } from "react";
import * as THREE from "three";

/**
 * Memoized wireframe edges for paper-craft boxes; disposes geometry cleanly on unmount.
 */
export function PaperBoxEdges({
  width,
  height,
  depth,
  color = "#151B28",
  opacity = 1,
  dashed = false,
}: {
  width: number;
  height: number;
  depth: number;
  color?: string;
  opacity?: number;
  dashed?: boolean;
}) {
  const geo = useMemo(() => {
    const src = new THREE.BoxGeometry(width, height, depth);
    const edges = new THREE.EdgesGeometry(src);
    src.dispose();
    if (dashed) {
      const len = edges.attributes.position.count;
      const dists = new Float32Array(len);
      const pos = edges.attributes.position;
      let acc = 0;
      for (let i = 0; i < len; i += 2) {
        const dx = pos.getX(i + 1) - pos.getX(i);
        const dy = pos.getY(i + 1) - pos.getY(i);
        const dz = pos.getZ(i + 1) - pos.getZ(i);
        dists[i] = acc;
        acc += Math.hypot(dx, dy, dz);
        dists[i + 1] = acc;
      }
      edges.setAttribute("lineDistance", new THREE.BufferAttribute(dists, 1));
    }
    return edges;
  }, [width, height, depth, dashed]);

  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <lineSegments geometry={geo}>
      {dashed ? (
        <lineDashedMaterial
          color={color}
          dashSize={0.075}
          gapSize={0.055}
          transparent={opacity < 1}
          opacity={opacity}
        />
      ) : (
        <lineBasicMaterial color={color} transparent={opacity < 1} opacity={opacity} />
      )}
    </lineSegments>
  );
}

/**
 * Memoized planar outline for desk plates & contact pads.
 */
export function PaperPlaneEdges({
  width,
  height,
  color = "#151B28",
  opacity = 0.45,
}: {
  width: number;
  height: number;
  color?: string;
  opacity?: number;
}) {
  const geo = useMemo(() => {
    const src = new THREE.PlaneGeometry(width, height);
    const edges = new THREE.EdgesGeometry(src);
    src.dispose();
    return edges;
  }, [width, height]);

  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <lineSegments geometry={geo}>
      <lineBasicMaterial color={color} transparent={opacity < 1} opacity={opacity} />
    </lineSegments>
  );
}
