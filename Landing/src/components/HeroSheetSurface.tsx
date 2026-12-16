"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Html, Text } from "@react-three/drei";
import { Check, Copy, ExternalLink } from "lucide-react";
import * as THREE from "three";
import { getLoadState } from "../lib/loadCoordinator";
import { getMotionMode } from "../lib/motionMode";
import { getPerfFlags } from "../lib/perfFlags";
import { scrollToShot, getEffectiveProgress } from "../lib/scrollStore";
import { clamp01, getShotState, INSTALL_COMMAND, REPO_URL, SHOTS } from "../lib/shots";
import { createInkTextRevealMaterial } from "../lib/sketchMaterials";

export interface HeroSheetTelemetry {
  angleDeg: number;
  underlineProgress: number;
  underlineActive: boolean;
  introDone: boolean;
  undoesWidth: number;
}

export const heroSheetRuntime: HeroSheetTelemetry = {
  angleDeg: 13.5,
  underlineProgress: 0,
  underlineActive: false,
  introDone: false,
  undoesWidth: 0.72,
};

interface HeroSheetSurfaceProps {
  sheetGroupRef: React.RefObject<THREE.Group | null>;
  onReady: () => void;
  isPortrait?: boolean;
}

export default function HeroSheetSurface({
  sheetGroupRef,
  onReady,
  isPortrait = false,
}: HeroSheetSurfaceProps) {
  const { camera } = useThree();

  const [copied, setCopied] = useState(false);
  const [undoesEndX, setUndoesEndX] = useState(-1.34 + 0.72);
  const [controlsInteractive, setControlsInteractive] = useState(true);

  const controlsWrapRef = useRef<HTMLDivElement>(null);
  const surfaceGroupRef = useRef<THREE.Group>(null);
  const slipMeshRef = useRef<THREE.Mesh>(null);
  const tapeLeftRef = useRef<THREE.Mesh>(null);
  const tapeRightRef = useRef<THREE.Mesh>(null);
  const underlineRef = useRef<THREE.Line>(null);
  const categoryUnderlineRef = useRef<THREE.Line>(null);
  const textKickerRef = useRef<THREE.Mesh>(null);
  const text1Ref = useRef<THREE.Mesh>(null);
  const textUndoesRef = useRef<THREE.Mesh>(null);
  const text2Ref = useRef<THREE.Mesh>(null);
  const textSubRef = useRef<THREE.Mesh>(null);

  const syncSetRef = useRef(new Set<string>());
  const readyFiredRef = useRef(false);
  const introStartRef = useRef<number | null>(null);
  const introDoneRef = useRef(false);
  const interactiveStateRef = useRef(true);

  // Scratch vectors for camera-to-sheet normal angle check
  const worldNormal = useMemo(() => new THREE.Vector3(), []);
  const worldOrigin = useMemo(() => new THREE.Vector3(), []);
  const toCamera = useMemo(() => new THREE.Vector3(), []);
  const worldQuat = useMemo(() => new THREE.Quaternion(), []);

  // Derived Troika SDF materials with noise-threshold ink-in baseline reveal
  const kickerMat = useMemo(() => createInkTextRevealMaterial("#1E3FD8", 0.0, 2.2), []);
  const line1Mat = useMemo(() => createInkTextRevealMaterial("#111111", 0.0, 2.0), []);
  const undoesMat = useMemo(() => createInkTextRevealMaterial("#B91C2E", 0.0, 0.78), []);
  const line2Mat = useMemo(() => createInkTextRevealMaterial("#111111", 0.0, 1.4), []);
  const subMat = useMemo(() => createInkTextRevealMaterial("#33373E", 0.0, 2.52), []);

  // Hand-drawn curved red underline stroke under "Undoes" (16 points drawn progressively)
  const underlineObj = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 15; i++) {
      const t = i / 15;
      const x = -1.34 + t * 0.72;
      const wave = Math.sin(t * Math.PI) * 0.016;
      pts.push(new THREE.Vector3(x, 0.215 + wave, 0.005));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: "#B91C2E", transparent: true, opacity: 1 });
    return new THREE.Line(geo, mat);
  }, []);

  // Cobalt underline under the first-screen category line ("A local-first harness for AI agents.")
  const categoryUnderlineObj = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const x = -1.34 + t * 1.44;
      const wave = Math.sin(t * Math.PI * 1.5) * 0.003;
      pts.push(new THREE.Vector3(x, 0.855 + wave, 0.005));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: "#1E3FD8", transparent: true, opacity: 1 });
    return new THREE.Line(geo, mat);
  }, []);

  useEffect(() => {
    return () => {
      kickerMat.dispose();
      line1Mat.dispose();
      undoesMat.dispose();
      line2Mat.dispose();
      subMat.dispose();
      underlineObj.geometry.dispose();
      (underlineObj.material as THREE.Material).dispose();
      categoryUnderlineObj.geometry.dispose();
      (categoryUnderlineObj.material as THREE.Material).dispose();
    };
  }, [kickerMat, line1Mat, undoesMat, line2Mat, subMat, underlineObj, categoryUnderlineObj]);

  // Update red underline curve geometry dynamically once "Undoes" Troika glyph width settles
  const updateUnderlineBounds = (width: number) => {
    heroSheetRuntime.undoesWidth = width;
    if (underlineRef.current) {
      const pos = underlineRef.current.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i <= 15; i++) {
        const t = i / 15;
        pos.setX(i, -1.34 + t * width);
      }
      pos.needsUpdate = true;
    }
    setUndoesEndX(-1.34 + width + 0.055);
  };

  const handleTextSync = (key: string, info?: { blockBounds?: number[] }) => {
    if (key === "undoes" && info?.blockBounds) {
      const w = Math.max(0.45, info.blockBounds[2] - info.blockBounds[0]);
      updateUnderlineBounds(w);
    }
    syncSetRef.current.add(key);
    if (!readyFiredRef.current && syncSetRef.current.size >= 5) {
      readyFiredRef.current = true;
      onReady();
    }
  };

  useFrame((state) => {
    const p = getEffectiveProgress();
    const s = getShotState(p);

    // 1. Angle check between top sheet +Y normal and vector to camera (pure geometric test)
    let angleDeg = 13.5;
    if (sheetGroupRef.current) {
      sheetGroupRef.current.getWorldQuaternion(worldQuat);
      sheetGroupRef.current.getWorldPosition(worldOrigin);
      worldNormal.set(0, 1, 0).applyQuaternion(worldQuat).normalize();
      toCamera.copy(camera.position).sub(worldOrigin).normalize();
      const dot = THREE.MathUtils.clamp(worldNormal.dot(toCamera), -1, 1);
      angleDeg = (Math.acos(dot) * 180) / Math.PI;
    }
    heroSheetRuntime.angleDeg = angleDeg;

    // Fade DOM controls out when sheet rotates > 30 deg off-facing (scrolling into Shot 02), back in on return
    const withinViewingCone = angleDeg <= 30 && s.activeIndex === 0 && s.localProgress < 0.72;
    const coneOpacity = withinViewingCone
      ? clamp01((30 - angleDeg) / 6) * clamp01((0.72 - s.localProgress) / 0.18)
      : 0;

    if (controlsWrapRef.current) {
      controlsWrapRef.current.style.opacity = String(coneOpacity);
      controlsWrapRef.current.style.pointerEvents = withinViewingCone ? "auto" : "none";
    }
    if (interactiveStateRef.current !== withinViewingCone) {
      interactiveStateRef.current = withinViewingCone;
      setControlsInteractive(withinViewingCone);
    }
    const perfOff = getPerfFlags().off;
    const { calmMotion } = getMotionMode();
    if (readyFiredRef.current && !introDoneRef.current && (perfOff.ink || calmMotion || isPortrait)) {
      introDoneRef.current = true;
    }

    // Scroll visibility factor for printed ink + taped slip (belongs strictly to Shot 01 cold open)
    const sheetFaceFade =
      s.activeIndex === 0 ? clamp01(1 - Math.max(0, s.localProgress - 0.55) / 0.32) : 0;

    if (surfaceGroupRef.current) {
      surfaceGroupRef.current.visible = sheetFaceFade > 0.01;
    }

    // Fade 3D black slip & tape opacity strictly with Shot 01 -> 02 scroll transition
    if (slipMeshRef.current) {
      (slipMeshRef.current.material as THREE.MeshBasicMaterial).opacity = sheetFaceFade;
    }
    if (tapeLeftRef.current) {
      (tapeLeftRef.current.material as THREE.MeshBasicMaterial).opacity = 0.74 * sheetFaceFade;
    }
    if (tapeRightRef.current) {
      (tapeRightRef.current.material as THREE.MeshBasicMaterial).opacity = 0.74 * sheetFaceFade;
    }

    // 2. First-load ~1.2s ink-in baseline reveal starts ONLY AFTER loader has cleared & unlocked intro
    if (readyFiredRef.current && introStartRef.current === null && getLoadState().introUnlocked) {
      introStartRef.current = state.clock.elapsedTime;
    }

    let introT = 0;
    let underlineT = 0;
    if (introDoneRef.current) {
      introT = 1;
      underlineT = 1;
    } else if (introStartRef.current !== null) {
      const elapsed = state.clock.elapsedTime - introStartRef.current;
      introT = clamp01(elapsed / 1.2);
      underlineT = clamp01((elapsed - 1.15) / 0.48);
      if (elapsed >= 1.75) {
        introDoneRef.current = true;
      }
    }

    heroSheetRuntime.underlineProgress = underlineT;
    heroSheetRuntime.underlineActive = !introDoneRef.current && underlineT > 0 && underlineT < 0.99;
    heroSheetRuntime.introDone = introDoneRef.current;
    if (!introDoneRef.current && getLoadState().introUnlocked) {
      state.invalidate();
    }

    const applyReveal = (mesh: THREE.Mesh | null, revealVal: number) => {
      const mat = mesh?.material as THREE.MeshBasicMaterial | undefined;
      if (!mat) return;
      const uni = mat.userData?.revealUniforms as { uReveal?: { value: number } } | undefined;
      if (uni?.uReveal) {
        uni.uReveal.value = revealVal;
      }
      mat.opacity = sheetFaceFade;
    };

    applyReveal(textKickerRef.current, introDoneRef.current ? 1.35 : clamp01(introT / 0.32) * 1.35);
    applyReveal(text1Ref.current, introDoneRef.current ? 1.35 : clamp01(introT / 0.42) * 1.35);
    applyReveal(
      textUndoesRef.current,
      introDoneRef.current ? 1.35 : clamp01((introT - 0.16) / 0.34) * 1.35
    );
    applyReveal(
      text2Ref.current,
      introDoneRef.current ? 1.35 : clamp01((introT - 0.30) / 0.38) * 1.35
    );
    applyReveal(
      textSubRef.current,
      introDoneRef.current ? 1.35 : clamp01((introT - 0.42) / 0.56) * 1.35
    );

    if (underlineRef.current) {
      const segs = Math.round(underlineT * 16);
      underlineRef.current.geometry.setDrawRange(0, segs);
      (underlineRef.current.material as THREE.LineBasicMaterial).opacity = sheetFaceFade;
    }
    if (categoryUnderlineRef.current) {
      const catSegs = Math.round(clamp01((introT - 0.35) / 0.5) * 13);
      categoryUnderlineRef.current.geometry.setDrawRange(0, catSegs);
      (categoryUnderlineRef.current.material as THREE.LineBasicMaterial).opacity = sheetFaceFade * 0.9;
    }
  });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(INSTALL_COMMAND);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <group
      ref={surfaceGroupRef}
      position={[0, 0.013, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
    >
      {/* Above-Headline Category Line */}
      <Text
        ref={textKickerRef}
        font="/fonts/ibm-plex-mono-regular.woff"
        fontSize={0.056}
        letterSpacing={0.02}
        anchorX="left"
        anchorY="top"
        position={[-1.34, 0.945, 0.002]}
        material={kickerMat}
        onSync={(mesh) => handleTextSync("kicker", mesh.textRenderInfo)}
      >
        {SHOTS[0].kicker}
      </Text>

      {/* Headline Line 1 (Troika SDF + Ink-in reveal shader) */}
      <Text
        ref={text1Ref}
        font="/fonts/instrument-serif-regular.woff"
        fontSize={0.265}
        letterSpacing={-0.02}
        lineHeight={1.0}
        anchorX="left"
        anchorY="top"
        position={[-1.34, 0.80, 0.002]}
        material={line1Mat}
        onSync={(mesh) => handleTextSync("line1", mesh.textRenderInfo)}
      >
        Checks its work.
      </Text>

      {/* Headline Line 2: Red italic "Undoes" + black " its mistakes." */}
      <Text
        ref={textUndoesRef}
        font="/fonts/instrument-serif-italic.woff"
        fontSize={0.265}
        letterSpacing={-0.02}
        lineHeight={1.0}
        anchorX="left"
        anchorY="top"
        position={[-1.34, 0.50, 0.002]}
        material={undoesMat}
        onSync={(mesh) => handleTextSync("undoes", mesh.textRenderInfo)}
      >
        Undoes
      </Text>

      <Text
        ref={text2Ref}
        font="/fonts/instrument-serif-regular.woff"
        fontSize={0.265}
        letterSpacing={-0.02}
        lineHeight={1.0}
        anchorX="left"
        anchorY="top"
        position={[undoesEndX, 0.50, 0.002]}
        material={line2Mat}
        onSync={(mesh) => handleTextSync("line2", mesh.textRenderInfo)}
      >
        its mistakes.
      </Text>

      {/* Red pen underline stroke drawn under "Undoes" after ink-in reveal */}
      <primitive ref={underlineRef} object={underlineObj} />

      {/* Cobalt underline under the first-screen category lead */}
      <primitive ref={categoryUnderlineRef} object={categoryUnderlineObj} />

      {/* Subhead (IBM Plex Mono subset + ink-in reveal) */}
      <Text
        ref={textSubRef}
        font="/fonts/ibm-plex-mono-regular.woff"
        fontSize={0.062}
        lineHeight={1.48}
        maxWidth={2.56}
        anchorX="left"
        anchorY="top"
        position={[-1.34, 0.165, 0.002]}
        material={subMat}
        onSync={(mesh) => handleTextSync("sub", mesh.textRenderInfo)}
      >
        {SHOTS[0].subline}
      </Text>

      {/* Black "Slip" Mesh Taped to the Sheet & Desktop DOM <Html transform> Controls (omitted on portrait mobile) */}
      {!isPortrait && (
        <>
          <mesh ref={slipMeshRef} position={[0, -0.66, 0.002]}>
            <boxGeometry args={[2.68, 0.44, 0.004]} />
            <meshBasicMaterial color="#111111" transparent opacity={1} />
          </mesh>

          <mesh ref={tapeLeftRef} position={[-1.22, -0.445, 0.005]} rotation={[0, 0, 0.24]}>
            <boxGeometry args={[0.26, 0.08, 0.003]} />
            <meshBasicMaterial color="#EAE5DA" transparent opacity={0.74} />
          </mesh>
          <mesh ref={tapeRightRef} position={[1.22, -0.445, 0.005]} rotation={[0, 0, -0.19]}>
            <boxGeometry args={[0.26, 0.08, 0.003]} />
            <meshBasicMaterial color="#EAE5DA" transparent opacity={0.74} />
          </mesh>
        </>
      )}

      {/* Real DOM Controls Inheriting Sheet Transform via <Html transform> — desktop/landscape ONLY */}
      {!isPortrait && !getPerfFlags().off.html && (
      <Html
        transform
        distanceFactor={2}
        scale={0.5}
        zIndexRange={[20, 15]}
        position={[0, -0.465, 0.008]}
        style={{ pointerEvents: "none" }}
      >
        <div
          ref={controlsWrapRef}
          data-hero-sheet-controls="true"
          inert={!controlsInteractive}
          style={{
            width: "536px",
            transform: "scale(2)",
            transformOrigin: "center",
            transition: "opacity 220ms cubic-bezier(0.16, 1, 0.3, 1)",
          }}
          className="select-auto"
        >
          {/* CTA Row */}
          <div className="flex items-center gap-[12px] mb-[20px]">
            <button
              type="button"
              onClick={() => scrollToShot(7)}
              style={{ height: "44px", padding: "0 20px", fontSize: "13px" }}
              className="group inline-flex items-center gap-[8px] whitespace-nowrap ink-btn-primary font-mono-label cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B91C2E] focus-visible:outline-offset-2"
            >
              <span>Run it locally</span>
              <span
                aria-hidden="true"
                className="w-[6px] h-[6px] rounded-full bg-[#B91C2E] transition-transform group-hover:scale-125"
              />
            </button>

            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{ height: "44px", padding: "0 18px", fontSize: "13px" }}
              className="inline-flex items-center gap-[8px] whitespace-nowrap ink-btn font-mono-label focus-visible:outline-2 focus-visible:outline-[#B91C2E] focus-visible:outline-offset-2"
            >
              <span>Read the source</span>
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>

          {/* Install Block Positioned Over the Black Taped Slip Mesh */}
          <div
            data-hero-slip-dom="true"
            style={{ height: "88px", padding: "12px 16px" }}
            className="flex flex-col justify-between text-[#F4F1EA]"
          >
            <div className="flex items-center justify-between gap-[8px]">
              <span
                style={{ fontSize: "10px" }}
                className="font-mono-label uppercase text-[#D2D6DC]"
              >
                Install from source
              </span>
              <button
                type="button"
                onClick={handleCopy}
                style={{ minHeight: "32px", padding: "0 10px", fontSize: "11px" }}
                className="inline-flex items-center gap-[6px] whitespace-nowrap rounded-[4px] border border-[rgba(244,241,234,0.35)] text-[#F4F1EA] hover:bg-[#F4F1EA] hover:text-[#111111] font-mono-label cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#F4F1EA] focus-visible:outline-offset-2"
                aria-label="Copy install command"
              >
                {copied ? (
                  <>
                    <Check size={12} strokeWidth={2} aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy size={12} strokeWidth={2} aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <pre
              style={{ fontSize: "11px", lineHeight: "16px" }}
              className="font-terminal text-[#F4F1EA] whitespace-pre-wrap break-words m-0"
            >
              <code>{INSTALL_COMMAND}</code>
            </pre>
          </div>
        </div>
      </Html>
      )}
    </group>
  );
}
