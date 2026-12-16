"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { ANATOMY_LABELS, STEP_BLOCKS } from "../../lib/dioramaWorld";
import {
  buildAnatomyFlagTexture,
  buildBlockSideTexture,
  buildLuggageTagTexture,
  buildStepBlockTopTexture,
  buildTapeBadgeTexture,
} from "../../lib/dioramaMaterials";
import { SEMANTIC_TOKENS } from "../../lib/tokens";
import { PaperBoxEdges } from "./PaperPrimitives";

export interface AnatomyBlockBeatProps {
  visible: boolean;
  explode: number;
  labelOpacity: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  groupRef?: React.RefObject<THREE.Group | null>;
}

const LAYER_OFFSETS = [0.72, 0.32, -0.04, -0.34] as const;

/**
 * Opening beat of Shot 02 (PLAN): Block 1 ("1. Inspect") explodes vertically into
 * 4 labeled layers (STEP, MODEL local, SNAPSHOT, VERIFY) with crisp pen leader lines,
 * then reassembles cleanly as blocks 2-5 fold up.
 */
export function AnatomyBlockBeat({
  visible,
  explode,
  labelOpacity,
  position = [-0.34, 0.06, 0.06],
  rotation = [0, 0, 0],
  groupRef,
}: AnatomyBlockBeatProps) {
  const internalRef = useRef<THREE.Group>(null);
  const rootRef = groupRef ?? internalRef;
  const blockSpec = STEP_BLOCKS[0];

  const topTex = useMemo(() => buildStepBlockTopTexture(blockSpec, "pinned", 1), [blockSpec]);
  const sideTex = useMemo(() => buildBlockSideTexture("pinned"), []);
  const localTex = useMemo(() => buildTapeBadgeTexture("local"), []);
  const snapTex = useMemo(() => buildLuggageTagTexture("SNAP 01"), []);
  const flagTextures = useMemo(
    () => ANATOMY_LABELS.map((txt) => buildAnatomyFlagTexture(txt)),
    []
  );

  useEffect(() => () => topTex.dispose(), [topTex]);
  useEffect(() => () => sideTex.dispose(), [sideTex]);
  useEffect(() => () => localTex.dispose(), [localTex]);
  useEffect(() => () => snapTex.dispose(), [snapTex]);
  useEffect(() => {
    return () => flagTextures.forEach((t) => t.dispose());
  }, [flagTextures]);

  // 4 shorter leader lines keeping label flags safely inside viewport & clear of right rail
  const leaderGeo = useMemo(() => {
    const pts = new Float32Array([0.46, 0, 0, 0.72, 0.06, 0]);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pts, 3));
    return g;
  }, []);

  useEffect(() => () => leaderGeo.dispose(), [leaderGeo]);

  if (!visible) return null;

  const ex = Math.max(0, Math.min(1, explode));
  const op = Math.max(0, Math.min(1, labelOpacity));

  return (
    <group ref={rootRef} position={position} rotation={rotation} scale={0.86}>
      {/* Layer 1 (Top): STEP ("1. Inspect" fold tile) */}
      <group position={[0, 0.24 + LAYER_OFFSETS[0] * ex, 0]}>
        <mesh>
          <boxGeometry args={[1.0, 0.28, 0.7]} />
          <meshBasicMaterial map={sideTex} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.143, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.98, 0.68]} />
          <meshBasicMaterial map={topTex} toneMapped={false} />
        </mesh>
        <PaperBoxEdges width={1.0} height={0.28} depth={0.7} color={SEMANTIC_TOKENS.ink.primary} />
        {op > 0.04 && (
          <group>
            <lineSegments geometry={leaderGeo}>
              <lineBasicMaterial color={SEMANTIC_TOKENS.cobalt.ink} transparent opacity={op} />
            </lineSegments>
            <mesh position={[1.02, 0.06, 0]}>
              <planeGeometry args={[0.6, 0.17]} />
              <meshBasicMaterial map={flagTextures[0]} transparent opacity={op} toneMapped={false} />
            </mesh>
          </group>
        )}
      </group>

      {/* Layer 2: MODEL local (flat base plate + "local" tape badge) */}
      <group position={[0, 0.1 + LAYER_OFFSETS[1] * ex, 0]}>
        <mesh>
          <boxGeometry args={[1.12, 0.036, 0.82]} />
          <meshBasicMaterial color="#E5DEC9" toneMapped={false} />
        </mesh>
        <PaperBoxEdges width={1.12} height={0.036} depth={0.82} color={SEMANTIC_TOKENS.cobalt.ink} />
        <mesh position={[-0.28, 0.022, 0.43]} rotation={[-Math.PI / 2, 0, -0.04]}>
          <planeGeometry args={[0.4, 0.15]} />
          <meshBasicMaterial map={localTex} toneMapped={false} />
        </mesh>
        {op > 0.04 && (
          <group>
            <lineSegments geometry={leaderGeo}>
              <lineBasicMaterial color={SEMANTIC_TOKENS.cobalt.ink} transparent opacity={op} />
            </lineSegments>
            <mesh position={[1.05, 0.06, 0]}>
              <planeGeometry args={[0.68, 0.17]} />
              <meshBasicMaterial map={flagTextures[1]} transparent opacity={op} toneMapped={false} />
            </mesh>
          </group>
        )}
      </group>

      {/* Layer 3: SNAPSHOT (manila luggage tag "SNAP 01" stepped forward cleanly below plate) */}
      <group position={[0.18, 0.06 + LAYER_OFFSETS[2] * ex, 0.34]}>
        <mesh rotation={[-0.12, -0.22, 0.05]}>
          <boxGeometry args={[0.48, 0.022, 0.24]} />
          <meshBasicMaterial color="#EAE3D2" toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2 - 0.12, -0.22, 0.05]}>
          <planeGeometry args={[0.48, 0.24]} />
          <meshBasicMaterial map={snapTex} toneMapped={false} />
        </mesh>
        <PaperBoxEdges width={0.48} height={0.022} depth={0.24} color={SEMANTIC_TOKENS.amber.textSafe} />
        {op > 0.04 && (
          <group position={[-0.18, 0, -0.34]}>
            <lineSegments geometry={leaderGeo}>
              <lineBasicMaterial color={SEMANTIC_TOKENS.amber.textSafe} transparent opacity={op} />
            </lineSegments>
            <mesh position={[1.03, 0.06, 0]}>
              <planeGeometry args={[0.62, 0.17]} />
              <meshBasicMaterial map={flagTextures[2]} transparent opacity={op} toneMapped={false} />
            </mesh>
          </group>
        )}
      </group>

      {/* Layer 4 (Bottom): VERIFY (check ring & gate tick footprint) */}
      <group position={[0, 0.02 + LAYER_OFFSETS[3] * ex, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.16, 0.22, 24]} />
          <meshBasicMaterial color={SEMANTIC_TOKENS.green.ink} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        <mesh position={[-0.04, 0.01, 0.02]} rotation={[-Math.PI / 2, 0, -0.68]}>
          <planeGeometry args={[0.11, 0.032]} />
          <meshBasicMaterial color={SEMANTIC_TOKENS.green.ink} toneMapped={false} />
        </mesh>
        <mesh position={[0.04, 0.01, -0.02]} rotation={[-Math.PI / 2, 0, 0.85]}>
          <planeGeometry args={[0.2, 0.032]} />
          <meshBasicMaterial color={SEMANTIC_TOKENS.green.ink} toneMapped={false} />
        </mesh>
        {op > 0.04 && (
          <group>
            <lineSegments geometry={leaderGeo}>
              <lineBasicMaterial color={SEMANTIC_TOKENS.green.textSafe} transparent opacity={op} />
            </lineSegments>
            <mesh position={[1.02, 0.06, 0]}>
              <planeGeometry args={[0.6, 0.17]} />
              <meshBasicMaterial map={flagTextures[3]} transparent opacity={op} toneMapped={false} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
}
