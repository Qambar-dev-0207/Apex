"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { getEffectiveProgress } from "../lib/scrollStore";
import { loadPrebakedSheet } from "../lib/bakedTextureLoader";
import { getMotionMode, useMotionMode } from "../lib/motionMode";
import { getPerfFlags } from "../lib/perfFlags";
import { getShotState } from "../lib/shots";
import {
  CONTACT_PHONE,
  QR_SOURCE_URL,
  getContactRows,
} from "../lib/contact";
import { encodeQrByteM } from "../lib/qrMatrix";
import { createInkNotebookMaterial } from "../lib/inkShaderMaterial";
import {
  CONTACT_ROW_BASELINES_PX,
  CONTACT_TAPED_LABEL_PX,
  bakeContactSheetInk,
} from "../lib/inkSheetBakers";
import { BakedSheetResult, inkVramTracker } from "../lib/inkPipeline";
import { PAGE_H, PAGE_W } from "../lib/sheetTemplate";

declare global {
  interface Window {
    __APEX_CONTACT_METRICS__?: {
      inkRatio: number;
      qrUrl: string;
      qrSize: number;
      rowCount: number;
      phoneRendered: boolean;
      overlapViolations: number;
      bakeMs: number;
      vramMB: number;
      baked: boolean;
    };
  }
}

function clamp01(v: number): number {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

const emptySubscribe = () => () => {};

export function EndCardSheetScene({ enabled }: { enabled: boolean }) {
  const { camera } = useThree();
  const { isPortrait } = useMotionMode();
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const linksWrapRef = useRef<HTMLDivElement>(null);

  const [linksInteractive, setLinksInteractive] = useState(false);
  const interactiveRef = useRef(false);

  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const contactRows = useMemo(() => getContactRows(isClient), [isClient]);

  const { sheetGeo, edgesGeo, edgeMat, tapeGeo, tapeMat } = useMemo(() => {
    const sg = new THREE.BoxGeometry(3.2, 0.022, 2.15);
    const eg = new THREE.EdgesGeometry(sg);
    const em = new THREE.LineBasicMaterial({
      color: "#1B2436",
      transparent: true,
      opacity: 0,
    });
    const tg = new THREE.BoxGeometry(0.16, 0.002, 0.052);
    const tm = new THREE.MeshBasicMaterial({
      color: "#DDD5C0",
      transparent: true,
      opacity: 0,
    });
    return { sheetGeo: sg, edgesGeo: eg, edgeMat: em, tapeGeo: tg, tapeMat: tm };
  }, []);

  const sharedAlphaRef = useRef({ value: 0 });
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);
  const edgeMatRef = useRef<THREE.LineBasicMaterial>(edgeMat);
  const tapeMatRef = useRef<THREE.MeshBasicMaterial>(tapeMat);
  const bakeStateRef = useRef<"idle" | "baking" | "ready">("idle");
  const bakeGenRef = useRef(0);
  const bakedRef = useRef<BakedSheetResult | null>(null);

  useEffect(() => {
    const labelUv = {
      x0: CONTACT_TAPED_LABEL_PX.x / PAGE_W,
      x1: (CONTACT_TAPED_LABEL_PX.x + CONTACT_TAPED_LABEL_PX.w) / PAGE_W,
      y0: 1 - (CONTACT_TAPED_LABEL_PX.y + CONTACT_TAPED_LABEL_PX.h) / PAGE_H,
      y1: 1 - CONTACT_TAPED_LABEL_PX.y / PAGE_H,
    };

    const mat = createInkNotebookMaterial({
      sharedAlphaUniform: sharedAlphaRef.current,
      ruledPaper: true,
      punchedMargin: false,
      tapedContactLabelBoxUv: labelUv,
    });
    materialRef.current = mat;
    if (meshRef.current) meshRef.current.material = mat;

    const runBake = async () => {
      if (bakeStateRef.current !== "idle") return;
      bakeStateRef.current = "baking";
      const myGen = ++bakeGenRef.current;
      const qr = encodeQrByteM(QR_SOURCE_URL);
      const mm = getMotionMode();
      const usePrebaked = mm.isPortrait || mm.isTouch;
      const res =
        (usePrebaked ? await loadPrebakedSheet("shot08-contact") : null) ??
        (await bakeContactSheetInk(qr));
      if (bakeGenRef.current !== myGen) {
        res.inkTexture.dispose();
        res.stainTexture.dispose();
        return;
      }
      bakedRef.current = res;
      bakeStateRef.current = "ready";
      inkVramTracker.set("shot08-contact", res.vramBytes);

      if (materialRef.current) {
        materialRef.current.uniforms.uInkTex.value = res.inkTexture;
        materialRef.current.uniforms.uStainTex.value = res.stainTexture;
        materialRef.current.uniforms.uHasInk.value = 1.0;
        materialRef.current.uniforms.uHasStain.value = 1.0;
      }

      window.__APEX_INK_LAYOUTS__ = window.__APEX_INK_LAYOUTS__ ?? {};
      window.__APEX_INK_LAYOUTS__["shot08-contact"] = {
        protectedRects: res.protectedRects,
        stainRects: res.stainRects,
        overlapViolations: res.overlapViolations,
        inkCoverageRatio: res.inkCoverageRatio,
        bakeMs: res.bakeMs,
        vramBytes: res.vramBytes,
        fallbackUsed: res.fallbackUsed,
      };

      window.__APEX_CONTACT_METRICS__ = {
        inkRatio: res.inkCoverageRatio,
        qrUrl: QR_SOURCE_URL,
        qrSize: qr.size,
        rowCount: getContactRows(true).length,
        phoneRendered: CONTACT_PHONE !== null,
        overlapViolations: res.overlapViolations,
        bakeMs: res.bakeMs,
        vramMB: inkVramTracker.getTotalMB(),
        baked: true,
      };
    };

    const grp = groupRef.current;
    if (grp) {
      (grp as unknown as { __runBake?: () => void }).__runBake = () => {
        void runBake();
      };
    }

    if (enabled && Math.abs(getShotState(getEffectiveProgress()).activeIndex - 7) <= 1) {
      void runBake();
    }

    const genRef = bakeGenRef;
    return () => {
      bakeStateRef.current = "idle";
      genRef.current++;
      if (bakedRef.current) {
        bakedRef.current.inkTexture.dispose();
        bakedRef.current.stainTexture.dispose();
        bakedRef.current = null;
      }
      inkVramTracker.remove("shot08-contact");
      materialRef.current = null;
      mat.dispose();
    };
  }, [enabled]);

  useEffect(() => {
    return () => {
      sheetGeo.dispose();
      edgesGeo.dispose();
      edgeMat.dispose();
      tapeGeo.dispose();
      tapeMat.dispose();
    };
  }, [sheetGeo, edgesGeo, edgeMat, tapeGeo, tapeMat]);

  const sheetNormal = useMemo(() => new THREE.Vector3(), []);
  const sheetQuat = useMemo(() => new THREE.Quaternion(), []);
  const camDir = useMemo(() => new THREE.Vector3(), []);
  const worldPos = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const g = groupRef.current;
    if (!g) return;

    const s = getShotState(getEffectiveProgress());
    const { activeIndex, localProgress } = s;

    // 1-shot-ahead lazy baking & far-texture disposal
    const withinOneShot = Math.abs(activeIndex - 7) <= 1;
    if (enabled && withinOneShot && bakeStateRef.current === "idle") {
      const fn = (g as unknown as { __runBake?: () => void }).__runBake;
      if (fn) fn();
    } else if (!withinOneShot && bakeStateRef.current === "ready") {
      bakeStateRef.current = "idle";
      bakeGenRef.current++;
      if (bakedRef.current) {
        bakedRef.current.inkTexture.dispose();
        bakedRef.current.stainTexture.dispose();
        bakedRef.current = null;
      }
      inkVramTracker.remove("shot08-contact");
      if (materialRef.current) {
        materialRef.current.uniforms.uInkTex.value = null;
        materialRef.current.uniforms.uStainTex.value = null;
        materialRef.current.uniforms.uHasInk.value = 0.0;
        materialRef.current.uniforms.uHasStain.value = 0.0;
      }
    }

    if (!enabled) {
      g.visible = false;
      sharedAlphaRef.current.value = 0;
      edgeMatRef.current.opacity = 0;
      tapeMatRef.current.opacity = 0;
      if (interactiveRef.current) {
        interactiveRef.current = false;
        setLinksInteractive(false);
      }
      return;
    }

    const inShot08 = activeIndex === 7;
    const fadeIn = inShot08 ? clamp01(localProgress / 0.08) : 0;
    const alpha = inShot08 ? Math.max(0.25, fadeIn) : 0;

    g.visible = alpha > 0.01;
    sharedAlphaRef.current.value = alpha;
    edgeMatRef.current.opacity = 0.88 * alpha;
    tapeMatRef.current.opacity = 0.72 * alpha;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (materialRef.current) {
      materialRef.current.uniforms.uStainReveal.value = reducedMotion
        ? 1.0
        : clamp01(localProgress / 0.14);
    }

    if (typeof window !== "undefined" && window.__APEX_CONTACT_METRICS__) {
      window.__APEX_CONTACT_METRICS__.vramMB = inkVramTracker.getTotalMB();
    }

    const settleT = clamp01(localProgress / 0.35);
    const smoothSettle = 1 - Math.pow(1 - settleT, 3);
    g.position.set(0, 0.032 + (1 - smoothSettle) * 0.08, (1 - smoothSettle) * -0.06);

    let activeNow = false;
    if (inShot08 && fadeIn > 0.25) {
      g.getWorldQuaternion(sheetQuat);
      g.getWorldPosition(worldPos);
      sheetNormal.set(0, 1, 0).applyQuaternion(sheetQuat).normalize();
      camDir.copy(camera.position).sub(worldPos).normalize();
      const cosAngle = sheetNormal.dot(camDir);
      activeNow = cosAngle > Math.cos((38 * Math.PI) / 180);
    }

    if (linksWrapRef.current) {
      const domAlpha = activeNow ? clamp01((fadeIn - 0.15) / 0.55) : 0;
      linksWrapRef.current.style.opacity = String(domAlpha);
      linksWrapRef.current.style.pointerEvents = activeNow ? "auto" : "none";
    }

    if (activeNow !== interactiveRef.current) {
      interactiveRef.current = activeNow;
      setLinksInteractive(activeNow);
    }
  });

  if (!enabled) return null;

  return (
    <group ref={groupRef} visible={false}>
      <mesh ref={meshRef} geometry={sheetGeo}>
        <meshBasicMaterial color="#F4F1EA" transparent opacity={0} />
      </mesh>
      <lineSegments geometry={edgesGeo} material={edgeMat} />

      {/* Translucent masking tape strips holding taped CONTACT label & taped QR slip */}
      <mesh geometry={tapeGeo} material={tapeMat} position={[-0.90, 0.013, -0.88]} rotation={[0, 0.32, 0]} />
      <mesh geometry={tapeGeo} material={tapeMat} position={[-0.44, 0.013, -0.83]} rotation={[0, -0.24, 0]} />
      <mesh geometry={tapeGeo} material={tapeMat} position={[0.64, 0.013, -0.32]} rotation={[0, 0.42, 0]} />
      <mesh geometry={tapeGeo} material={tapeMat} position={[1.41, 0.013, 0.62]} rotation={[0, 0.36, 0]} />

      {/* Transparent, Selectable & Focusable <a> Hit Targets Over Baked Ink Links (desktop/landscape only — mobile uses DOM card links) */}
      {!isPortrait && !getPerfFlags().off.html && (
      <group rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.014, 0]}>
        <Html
          transform
          distanceFactor={2}
          scale={0.5}
          zIndexRange={[20, 15]}
          position={[0, 0, 0]}
          style={{ pointerEvents: "none" }}
        >
          <div
            ref={linksWrapRef}
            data-contact-sheet-links="true"
            inert={!linksInteractive}
            style={{
              width: "640px",
              height: "430px",
              position: "relative",
              transform: "scale(2)",
              transformOrigin: "center",
              opacity: 0,
              transition: "opacity 200ms cubic-bezier(0.16, 1, 0.3, 1)",
            }}
            className="select-auto"
          >
            {/*
              TODO(pen-engine): trigger handwritten "Qambar" flourish on canvas & set fountain pen down on desk
              when pen-all engine merges with ink-type.
            */}
            {contactRows.map((row, idx) => {
              const baselineY = CONTACT_ROW_BASELINES_PX[idx] ?? 260 + idx * 56;
              const topPx = (baselineY - 26) * 0.625;
              const leftPx = 200 * 0.625;
              const widthPx = 440 * 0.625;
              return (
                <div
                  key={row.id}
                  style={{
                    position: "absolute",
                    left: `${leftPx}px`,
                    top: `${topPx}px`,
                    width: `${widthPx}px`,
                    height: "32px",
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  <a
                    href={row.href}
                    target={row.external ? "_blank" : undefined}
                    rel={row.external ? "noreferrer" : undefined}
                    data-contact-link={row.id}
                    aria-label={`${row.label}: ${row.displayValue}`}
                    className="group relative inline-flex items-center whitespace-nowrap px-1 py-0.5 min-h-[28px] text-[15px] leading-none text-transparent selection:bg-[#1B2436]/20 selection:text-transparent focus-visible:outline-2 focus-visible:outline-[#B91C2E] focus-visible:outline-offset-2"
                  >
                    {/* Hover draws a quick transparent-ink pen scribble highlight under/over baked text */}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 220 28"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute inset-0 w-full h-full opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150"
                    >
                      <path
                        d="M 4 17 Q 55 11, 112 16 T 214 14 M 8 22 Q 80 25, 152 21 T 210 23"
                        fill="none"
                        stroke="#1E3FD8"
                        strokeOpacity="0.32"
                        strokeWidth="6"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span>{row.displayValue}</span>
                  </a>
                </div>
              );
            })}
          </div>
        </Html>
      </group>
      )}
    </group>
  );
}
