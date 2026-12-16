"use client";

import React, { useEffect, useMemo } from "react";
import { buildFileTileTexture } from "../../lib/dioramaMaterials";
import { getPerfFlags } from "../../lib/perfFlags";
import { PaperBoxEdges } from "./PaperPrimitives";

export interface FileTileAssetProps {
  editProgress?: number;
  failed?: boolean;
  restored?: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}

/**
 * Desk-mounted thick code tile showing `src/calc.py` (`def add(a, b): / return a + b`).
 * On failure, line 2 receives a jagged red strike + `SyntaxError line 2` without fabricated code.
 */
export function FileTileAsset({
  editProgress = 1,
  failed = false,
  restored = false,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}: FileTileAssetProps) {
  const bucketedEdit = Math.round(Math.max(0, Math.min(1, editProgress)) * 12) / 12;

  const tileTex = useMemo(
    () =>
      buildFileTileTexture({
        editProgress: bucketedEdit,
        failed,
        restored,
      }),
    [bucketedEdit, failed, restored]
  );

  useEffect(() => () => tileTex.dispose(), [tileTex]);

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Contact shadow */}
      {!getPerfFlags().off.shadows && (
        <mesh position={[0.06, 0.004, 0.07]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.56, 1.02]} />
          <meshBasicMaterial color="#CFC7B4" transparent opacity={0.6} toneMapped={false} />
        </mesh>
      )}

      {/* Thick Paper Stock Tile */}
      <group position={[0, 0.028, 0]}>
        <mesh>
          <boxGeometry args={[1.5, 0.052, 0.96]} />
          <meshBasicMaterial color="#E5DEC9" toneMapped={false} />
        </mesh>
        <PaperBoxEdges
          width={1.5}
          height={0.052}
          depth={0.96}
          color={failed ? "#B91C2E" : "#151B28"}
        />
      </group>

      {/* Printed `src/calc.py` Top Surface */}
      <mesh position={[0, 0.056, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.46, 0.92]} />
        <meshBasicMaterial map={tileTex} toneMapped={false} />
      </mesh>

      {/* Cream Bottom-Left Corner Tape Strip (clear of title, SyntaxError, and RESTORED stamp) */}
      <mesh position={[-0.62, 0.059, 0.39]} rotation={[-Math.PI / 2, 0, -0.45]}>
        <planeGeometry args={[0.19, 0.075]} />
        <meshBasicMaterial color="#E5DDC6" transparent opacity={0.82} toneMapped={false} />
      </mesh>
    </group>
  );
}
