"use client";

import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  buildBlockSideTexture,
  buildLuggageTagTexture,
  buildStepBlockTopTexture,
  buildTapeBadgeTexture,
} from "../../lib/dioramaMaterials";
import { BlockStateSkin, StepBlockSpec } from "../../lib/dioramaWorld";
import { getPerfFlags } from "../../lib/perfFlags";
import { SEMANTIC_TOKENS } from "../../lib/tokens";
import { PaperBoxEdges, PaperPlaneEdges } from "./PaperPrimitives";
import { InkBurstVfx, PaperDustVfx } from "./DioramaVfx";

export interface StepBlockAssetProps {
  spec: StepBlockSpec;
  skin: BlockStateSkin;
  /** 0..1 progressive ink hatch when skin === "running" */
  runProgress?: number;
  /** 0..1 re-extrusion height factor when skin === "restored" */
  restoreProgress?: number;
  /** 0..1 lift override for cloud blocks; defaults to raised for cloud in gallery */
  cloudLift?: number;
  /** Shot 04 ONLY: tint cloud paper cutout, strings, and tape badge with semantic violet */
  violetCloud?: boolean;
  showSnapTag?: boolean;
  showModelBadge?: boolean;
  /** When true, keeps block labels horizontal under 90-deg portrait lane rotation */
  uprightPortrait?: boolean;
  /** 0..1 ink-burst progress on impact transitions (fail/verified/pinned) */
  vfxBurst?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}

/**
 * Hero paper-craft asset (1.0 x 0.4 x 0.7): folded card stock tile with taped edge,
 * output peg / input socket, model route base-plate vs 3-string paper cloud, and SNAP tag.
 */
export function StepBlockAsset({
  spec,
  skin,
  runProgress = 0.68,
  restoreProgress = 0.78,
  cloudLift,
  violetCloud = false,
  showSnapTag = false,
  showModelBadge = true,
  uprightPortrait = false,
  vfxBurst = 0.72,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}: StepBlockAssetProps) {
  const isPlanned = skin === "planned";
  const isPinned = skin === "pinned";
  const isRestored = skin === "restored";
  const isCloud = spec.route === "cloud";

  const bucketedRun = skin === "running" ? Math.round(runProgress * 12) / 12 : 1;

  const topTex = useMemo(
    () => buildStepBlockTopTexture(spec, skin, bucketedRun),
    [spec, skin, bucketedRun]
  );
  const sideTex = useMemo(() => buildBlockSideTexture(skin), [skin]);
  const tapeTex = useMemo(
    () => buildTapeBadgeTexture(spec.route, violetCloud && isCloud),
    [spec.route, violetCloud, isCloud]
  );
  const snapTex = useMemo(
    () => (spec.snapTag ? buildLuggageTagTexture(spec.snapTag) : null),
    [spec.snapTag]
  );

  useEffect(() => () => topTex.dispose(), [topTex]);
  useEffect(() => () => sideTex.dispose(), [sideTex]);
  useEffect(() => () => tapeTex.dispose(), [tapeTex]);
  useEffect(() => () => snapTex?.dispose(), [snapTex]);

  // Geometries shared per instance mount
  const { bodyGeo, edgesGeo, pegGeo, socketGeo, tapeGeo, stringGeo } = useMemo(() => {
    const bg = new THREE.BoxGeometry(1.0, 0.4, 0.7);
    const eg = new THREE.EdgesGeometry(bg);
    const len = eg.attributes.position.count;
    const dists = new Float32Array(len);
    const pos = eg.attributes.position;
    let acc = 0;
    for (let i = 0; i < len; i += 2) {
      const dx = pos.getX(i + 1) - pos.getX(i);
      const dy = pos.getY(i + 1) - pos.getY(i);
      const dz = pos.getZ(i + 1) - pos.getZ(i);
      dists[i] = acc;
      acc += Math.hypot(dx, dy, dz);
      dists[i + 1] = acc;
    }
    eg.setAttribute("lineDistance", new THREE.BufferAttribute(dists, 1));
    const pg = new THREE.CylinderGeometry(0.048, 0.048, 0.14, 12);
    pg.rotateZ(Math.PI / 2);
    const sg = new THREE.RingGeometry(0.036, 0.068, 14);
    sg.rotateY(Math.PI / 2);
    const tg = new THREE.BoxGeometry(0.28, 0.014, 0.11);

    // 3 fine suspension hair strings for cloud route
    const linePts = new Float32Array([
      -0.34, 0.2, -0.2, -0.26, 0.62, -0.14,
      0.34, 0.2, -0.2, 0.26, 0.62, -0.14,
      0.0, 0.2, 0.24, 0.0, 0.62, 0.16,
    ]);
    const stg = new THREE.BufferGeometry();
    stg.setAttribute("position", new THREE.BufferAttribute(linePts, 3));

    return { bodyGeo: bg, edgesGeo: eg, pegGeo: pg, socketGeo: sg, tapeGeo: tg, stringGeo: stg };
  }, []);

  useEffect(() => {
    return () => {
      bodyGeo.dispose();
      edgesGeo.dispose();
      pegGeo.dispose();
      socketGeo.dispose();
      tapeGeo.dispose();
      stringGeo.dispose();
    };
  }, [bodyGeo, edgesGeo, pegGeo, socketGeo, tapeGeo, stringGeo]);

  const effectiveLift = cloudLift !== undefined ? cloudLift : isCloud && !isPlanned ? 0.38 : 0.0;
  const bodyScaleY = isRestored ? Math.max(0.25, restoreProgress) : 1.0;

  const sideMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: sideTex,
        transparent: isPlanned,
        opacity: isPlanned ? 0.32 : 1.0,
        toneMapped: false,
      }),
    [sideTex, isPlanned]
  );
  const topMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: topTex,
        transparent: isPlanned,
        opacity: isPlanned ? 0.55 : 1.0,
        toneMapped: false,
      }),
    [topTex, isPlanned]
  );

  useEffect(() => () => sideMat.dispose(), [sideMat]);
  useEffect(() => () => topMat.dispose(), [topMat]);

  const boxMaterials = useMemo(
    () => [sideMat, sideMat, topMat, sideMat, sideMat, sideMat],
    [sideMat, topMat]
  );

  const edgeColor =
    skin === "failed"
      ? SEMANTIC_TOKENS.red.ink
      : skin === "verified" || isRestored
        ? SEMANTIC_TOKENS.green.textSafe
        : skin === "running"
          ? SEMANTIC_TOKENS.cobalt.ink
          : isPlanned
            ? SEMANTIC_TOKENS.ink.pencil
            : SEMANTIC_TOKENS.ink.primary;
  const tileCenterY = 0.2 * bodyScaleY + effectiveLift;

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Consistent tinted directional hatched contact shadow on desk */}
      {!getPerfFlags().off.shadows && (
        <mesh position={[0.06, 0.005, 0.07]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.08, 0.78]} />
          <meshBasicMaterial
            color="#CFC7B4"
            transparent
            opacity={isCloud && effectiveLift > 0.1 ? 0.28 : 0.62}
            toneMapped={false}
          />
        </mesh>
      )}

      {/* Model Base Plate (LOCAL grounded vs CLOUD lifted tether base) */}
      {showModelBadge && (
        <group position={[0, 0.014, 0]}>
          <mesh>
            <boxGeometry args={[1.14, 0.024, 0.84]} />
            <meshBasicMaterial color={isCloud ? "#EAE5DA" : "#E5DEC9"} toneMapped={false} />
          </mesh>
          <group position={[0, 0.013, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <PaperPlaneEdges width={1.14} height={0.84} color="#151B28" opacity={0.45} />
          </group>
          {/* "local" tape label pinned on base plate front-left for grounded local blocks */}
          {!isCloud && (
            <mesh
              position={uprightPortrait ? [0.45, 0.018, 0.28] : [-0.3, 0.018, 0.45]}
              rotation={[-Math.PI / 2, 0, uprightPortrait ? Math.PI / 2 : -0.04]}
            >
              <planeGeometry args={[0.38, 0.14]} />
              <meshBasicMaterial map={tapeTex} toneMapped={false} />
            </mesh>
          )}
        </group>
      )}

      {/* Restored Pencil-Grey Outer Dashed Ghost Shell */}
      {isRestored && (
        <group position={[0, 0.2 + effectiveLift, 0]}>
          <PaperBoxEdges
            width={1.04}
            height={0.42}
            depth={0.73}
            color="#525760"
            opacity={0.75}
            dashed
          />
        </group>
      )}

      {/* Main Paper-Craft Step Block */}
      <group position={[0, tileCenterY, 0]} scale={[1, bodyScaleY, 1]}>
        <mesh geometry={bodyGeo} material={boxMaterials} />
        {uprightPortrait && (
          <mesh position={[0, 0.203, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]}>
            <planeGeometry args={[0.68, 0.96]} />
            <meshBasicMaterial
              map={topTex}
              transparent={isPlanned}
              opacity={isPlanned ? 0.55 : 1.0}
              toneMapped={false}
            />
          </mesh>
        )}
        <lineSegments geometry={edgesGeo}>
          {isPlanned ? (
            <lineDashedMaterial color="#525760" dashSize={0.075} gapSize={0.05} />
          ) : (
            <lineBasicMaterial color={edgeColor} />
          )}
        </lineSegments>

        {/* Cream Masking Tape Strip across upper front-left fold edge */}
        <mesh
          geometry={tapeGeo}
          position={[-0.28, 0.205, 0.29]}
          rotation={[0.04, 0.16, 0]}
        >
          <meshBasicMaterial color="#E5DDC6" transparent opacity={0.88} toneMapped={false} />
        </mesh>

        {/* Right Output Peg (+X) & Left Input Socket (-X) */}
        <mesh geometry={pegGeo} position={[0.55, 0, 0]}>
          <meshBasicMaterial
            color={
              skin === "verified" || isRestored
                ? SEMANTIC_TOKENS.green.ink
                : "#D6CEB8"
            }
            toneMapped={false}
          />
        </mesh>
        <mesh geometry={socketGeo} position={[-0.504, 0, 0]}>
          <meshBasicMaterial color={SEMANTIC_TOKENS.ink.primary} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>

        {/* Pushpin (pinned state — cobalt APEX pin cap) */}
        {isPinned && (
          <group position={[0.36, 0.24, -0.22]}>
            <mesh position={[0, 0.05, 0]}>
              <cylinderGeometry args={[0.052, 0.036, 0.045, 14]} />
              <meshBasicMaterial color={SEMANTIC_TOKENS.cobalt.ink} toneMapped={false} />
            </mesh>
            <mesh position={[0, 0, 0]}>
              <cylinderGeometry args={[0.01, 0.01, 0.08, 8]} />
              <meshBasicMaterial color="#525760" toneMapped={false} />
            </mesh>
          </group>
        )}

        {/* Hand-Cut Layered Paper Cloud + 3 Hair Strings (cloud route; violet tint in Shot 04 ONLY) */}
        {isCloud && showModelBadge && (
          <group>
            <lineSegments geometry={stringGeo}>
              <lineBasicMaterial
                color={violetCloud ? SEMANTIC_TOKENS.violet.ink : "#525760"}
                transparent
                opacity={violetCloud ? 0.88 : 0.78}
              />
            </lineSegments>
            {/* Layered Cloud Cutout at top of 3 strings */}
            <group position={[0, 0.72, 0]}>
              <mesh position={[0, 0, 0]}>
                <boxGeometry args={[0.84, 0.18, 0.42]} />
                <meshBasicMaterial
                  color={violetCloud ? SEMANTIC_TOKENS.violet.wash : "#F4F1EA"}
                  toneMapped={false}
                />
              </mesh>
              <mesh position={[-0.24, 0.07, 0]}>
                <boxGeometry args={[0.34, 0.14, 0.36]} />
                <meshBasicMaterial
                  color={violetCloud ? SEMANTIC_TOKENS.violet.wash : "#F4F1EA"}
                  toneMapped={false}
                />
              </mesh>
              <mesh position={[0.2, 0.09, 0]}>
                <boxGeometry args={[0.38, 0.16, 0.36]} />
                <meshBasicMaterial
                  color={violetCloud ? SEMANTIC_TOKENS.violet.wash : "#F4F1EA"}
                  toneMapped={false}
                />
              </mesh>
              {/* Crisp ink border on cloud silhouette */}
              <PaperBoxEdges
                width={0.84}
                height={0.18}
                depth={0.42}
                color={violetCloud ? SEMANTIC_TOKENS.violet.ink : "#151B28"}
              />
              {/* "cloud" tape badge on viewer-facing cloud face */}
              <mesh
                position={uprightPortrait ? [0.425, 0, 0] : [0, 0, 0.215]}
                rotation={[0, uprightPortrait ? Math.PI / 2 : 0, 0]}
              >
                <planeGeometry args={[0.42, 0.15]} />
                <meshBasicMaterial map={tapeTex} toneMapped={false} />
              </mesh>
            </group>
          </group>
        )}

        {/* Manila Luggage Snapshot Tag tied to viewer-side corner */}
        {showSnapTag && snapTex && (
          <group
            position={[0.56, -0.06, 0.34]}
            rotation={uprightPortrait ? [0.06, Math.PI / 2, 0] : [0.1, -0.35, 0.08]}
          >
            <mesh>
              <boxGeometry args={[0.36, 0.018, 0.18]} />
              <meshBasicMaterial color="#EAE3D2" toneMapped={false} />
            </mesh>
            <mesh position={[0, 0.011, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.36, 0.18]} />
              <meshBasicMaterial map={snapTex} toneMapped={false} />
            </mesh>
            <PaperBoxEdges width={0.36} height={0.018} depth={0.18} color="#151B28" />
          </group>
        )}
      </group>

      {/* Stepped stop-motion dust flecks around suspended cloud blocks */}
      {isCloud && effectiveLift > 0.12 && (
        <PaperDustVfx active spreadX={0.7} height={0.85} position={[0, effectiveLift * 0.4, 0]} />
      )}

      {/* Deterministic ink-on-paper impact splatters & starbursts */}
      {(skin === "failed" || skin === "verified" || isPinned) && vfxBurst > 0.02 && (
        <InkBurstVfx
          variant={skin === "failed" ? "fail" : isPinned ? "pin" : "pass"}
          progress={vfxBurst}
          position={[0, tileCenterY + 0.18, 0]}
          scale={skin === "failed" ? 0.92 : 0.76}
        />
      )}
    </group>
  );
}
