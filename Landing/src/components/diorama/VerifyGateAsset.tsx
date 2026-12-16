"use client";

import React, { useEffect, useMemo } from "react";
import { buildGateSignTexture } from "../../lib/dioramaMaterials";
import { GATE_DATA } from "../../lib/dioramaWorld";
import { getPerfFlags } from "../../lib/perfFlags";
import { SEMANTIC_TOKENS } from "../../lib/tokens";
import { PaperBoxEdges } from "./PaperPrimitives";
import { InkBurstVfx } from "./DioramaVfx";

export type VerifyGateState = "idle" | "pass" | "fail";

export interface VerifyGateAssetProps {
  gateState: VerifyGateState;
  /** 0..1 stamp bounce amplitude when gateState === "fail" */
  stampBounce?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}

/**
 * Hand-drawn paper arch with pivoted barrier arm:
 * - pass: arm lifts + black ink tick banner
 * - fail: arm slams closed + red X + bouncing REJECTED stamp
 */
export function VerifyGateAsset({
  gateState,
  stampBounce = 0.2,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}: VerifyGateAssetProps) {
  const archTex = useMemo(() => buildGateSignTexture(GATE_DATA.stationLabel, "arch"), []);
  const rejTex = useMemo(() => buildGateSignTexture(GATE_DATA.stampLabel, "rejected"), []);

  useEffect(() => () => archTex.dispose(), [archTex]);
  useEffect(() => () => rejTex.dispose(), [rejTex]);

  const armAngle = gateState === "pass" ? 0.68 : gateState === "fail" ? 0.0 : 0.12;
  const postMatColor =
    gateState === "fail" ? SEMANTIC_TOKENS.red.wash : SEMANTIC_TOKENS.cobalt.wash;
  const borderColor =
    gateState === "fail" ? SEMANTIC_TOKENS.red.ink : SEMANTIC_TOKENS.cobalt.ink;
  const lampColor =
    gateState === "pass"
      ? SEMANTIC_TOKENS.green.ink
      : gateState === "fail"
        ? SEMANTIC_TOKENS.red.ink
        : "#D6CEB8";
  const bounceLift = gateState === "fail" ? Math.sin(stampBounce * Math.PI) * 0.14 : 0;

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Hatched desk shadow */}
      {!getPerfFlags().off.shadows && (
        <mesh position={[0.06, 0.005, 0.07]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.66, 0.34]} />
          <meshBasicMaterial color="#CFC7B4" transparent opacity={0.55} toneMapped={false} />
        </mesh>
      )}

      {/* Left Post */}
      <group position={[-0.68, 0.56, 0]}>
        <mesh>
          <boxGeometry args={[0.12, 1.12, 0.16]} />
          <meshBasicMaterial color={postMatColor} toneMapped={false} />
        </mesh>
        <PaperBoxEdges width={0.12} height={1.12} depth={0.16} color={borderColor} />
      </group>

      {/* Right Post */}
      <group position={[0.68, 0.56, 0]}>
        <mesh>
          <boxGeometry args={[0.12, 1.12, 0.16]} />
          <meshBasicMaterial color={postMatColor} toneMapped={false} />
        </mesh>
        <PaperBoxEdges width={0.12} height={1.12} depth={0.16} color={borderColor} />
      </group>

      {/* Top Lintel Beam + "VERIFY" Arch Banner */}
      <group position={[0, 1.24, 0]}>
        <mesh>
          <boxGeometry args={[1.56, 0.26, 0.18]} />
          <meshBasicMaterial color="#EAE3D2" toneMapped={false} />
        </mesh>
        <PaperBoxEdges width={1.56} height={0.26} depth={0.18} color={borderColor} />
      </group>
      <mesh position={[0, 1.24, 0.095]}>
        <planeGeometry args={[0.92, 0.24]} />
        <meshBasicMaterial map={archTex} toneMapped={false} />
      </mesh>

      {/* Pivoted Barrier Arm hinged below lintel so VERIFY sign stays unobstructed */}
      <group position={[-0.58, 0.44, 0.08]} rotation={[0, 0, armAngle]}>
        <mesh position={[0.56, 0, 0]}>
          <boxGeometry args={[1.12, 0.08, 0.05]} />
          <meshBasicMaterial
            color={
              gateState === "fail"
                ? SEMANTIC_TOKENS.red.ink
                : gateState === "pass"
                  ? SEMANTIC_TOKENS.green.textSafe
                  : SEMANTIC_TOKENS.cobalt.ink
            }
            toneMapped={false}
          />
        </mesh>
        {/* Pivot Hinge Circle */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.055, 0.055, 0.07, 14]} />
          <meshBasicMaterial color="#EAE3D2" toneMapped={false} />
        </mesh>
      </group>

      {/* Passing / Fail Status Gate Lamp on Right Lintel Pier */}
      <group position={[0.68, 1.24, 0.11]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.075, 0.075, 0.03, 16]} />
          <meshBasicMaterial color={lampColor} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0, 0.017]}>
          <ringGeometry args={[0.07, 0.088, 16]} />
          <meshBasicMaterial color={borderColor} toneMapped={false} />
        </mesh>
      </group>

      {/* Pass State: Green Ink Tick Crest above Arch */}
      {gateState === "pass" && (
        <group position={[0.56, 1.48, 0.08]}>
          <mesh position={[-0.08, -0.02, 0]} rotation={[0, 0, -0.7]}>
            <boxGeometry args={[0.14, 0.036, 0.02]} />
            <meshBasicMaterial color={SEMANTIC_TOKENS.green.ink} toneMapped={false} />
          </mesh>
          <mesh position={[0.04, 0.03, 0]} rotation={[0, 0, 0.85]}>
            <boxGeometry args={[0.26, 0.036, 0.02]} />
            <meshBasicMaterial color={SEMANTIC_TOKENS.green.ink} toneMapped={false} />
          </mesh>
          <InkBurstVfx variant="pass" progress={0.68} position={[0, 0.02, 0]} scale={0.55} />
        </group>
      )}

      {/* Fail State: Red X + Bouncing "REJECTED" Stamp + Red Impact Splatter */}
      {gateState === "fail" && (
        <group>
          <group position={[0, 0.78, 0.12]}>
            <mesh rotation={[0, 0, 0.78]}>
              <boxGeometry args={[0.42, 0.055, 0.02]} />
              <meshBasicMaterial color="#B91C2E" toneMapped={false} />
            </mesh>
            <mesh rotation={[0, 0, -0.78]}>
              <boxGeometry args={[0.42, 0.055, 0.02]} />
              <meshBasicMaterial color="#B91C2E" toneMapped={false} />
            </mesh>
          </group>

          <group
            position={[0.12, 0.34 + bounceLift, 0.15]}
            rotation={[0, 0, -0.14]}
          >
            <mesh>
              <boxGeometry args={[0.88, 0.25, 0.03]} />
              <meshBasicMaterial color="#FDF0F1" toneMapped={false} />
            </mesh>
            <mesh position={[0, 0, 0.018]}>
              <planeGeometry args={[0.86, 0.24]} />
              <meshBasicMaterial map={rejTex} toneMapped={false} />
            </mesh>
          </group>
          <group position={[0.12, 0.34 + bounceLift, 0.11]} rotation={[Math.PI / 2, 0, 0]}>
            <InkBurstVfx
              variant="fail"
              progress={0.45 + stampBounce * 0.45}
              position={[0, 0, 0]}
              scale={0.95}
            />
          </group>
        </group>
      )}
    </group>
  );
}
