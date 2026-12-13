"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { getEffectiveProgress } from "../lib/scrollStore";
import { getShotState } from "../lib/shots";
import {
  buildContactSheetTexture,
  createGroupDocumentSheetMaterial,
  measureCanvasInkRatio,
} from "../lib/noteSheetRenderer";
import {
  CONTACT_PHONE,
  QR_SOURCE_URL,
  getContactRows,
} from "../lib/contact";
import { encodeQrByteM } from "../lib/qrMatrix";

declare global {
  interface Window {
    __APEX_CONTACT_METRICS__?: {
      inkRatio: number;
      qrUrl: string;
      qrSize: number;
      rowCount: number;
      phoneRendered: boolean;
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
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const linksWrapRef = useRef<HTMLDivElement>(null);

  const [linksInteractive, setLinksInteractive] = useState(false);
  const interactiveRef = useRef(false);

  // Runtime email assembly after hydration so static HTML omits literal mailto strings
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const contactRows = useMemo(() => getContactRows(isClient), [isClient]);

  const { sheetGeo, edgesGeo, edgeMat } = useMemo(() => {
    const sg = new THREE.BoxGeometry(3.2, 0.022, 2.15);
    const eg = new THREE.EdgesGeometry(sg);
    const em = new THREE.LineBasicMaterial({
      color: "#111111",
      transparent: true,
      opacity: 0,
    });
    return { sheetGeo: sg, edgesGeo: eg, edgeMat: em };
  }, []);

  const sharedAlphaRef = useRef({ value: 0 });
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);
  const edgeMatRef = useRef<THREE.LineBasicMaterial>(edgeMat);

  useEffect(() => {
    if (!enabled) return;
    const qr = encodeQrByteM(QR_SOURCE_URL);
    const { texture, canvas } = buildContactSheetTexture(qr);
    const inkRatio = measureCanvasInkRatio(canvas);

    window.__APEX_CONTACT_METRICS__ = {
      inkRatio: Number(inkRatio.toFixed(4)),
      qrUrl: QR_SOURCE_URL,
      qrSize: qr.size,
      rowCount: getContactRows(true).length,
      phoneRendered: CONTACT_PHONE !== null,
    };

    const mat = createGroupDocumentSheetMaterial(texture, sharedAlphaRef.current);
    materialRef.current = mat;
    if (meshRef.current) {
      meshRef.current.material = mat;
    }

    return () => {
      materialRef.current = null;
      mat.dispose();
      texture.dispose();
    };
  }, [enabled]);

  useEffect(() => {
    return () => {
      sheetGeo.dispose();
      edgesGeo.dispose();
      edgeMat.dispose();
    };
  }, [sheetGeo, edgesGeo, edgeMat]);

  const sheetNormal = useMemo(() => new THREE.Vector3(), []);
  const sheetQuat = useMemo(() => new THREE.Quaternion(), []);
  const camDir = useMemo(() => new THREE.Vector3(), []);
  const worldPos = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const g = groupRef.current;
    if (!g) return;

    if (!enabled) {
      g.visible = false;
      sharedAlphaRef.current.value = 0;
      edgeMatRef.current.opacity = 0;
      if (interactiveRef.current) {
        interactiveRef.current = false;
        setLinksInteractive(false);
      }
      return;
    }

    const s = getShotState(getEffectiveProgress());
    const { activeIndex, localProgress } = s;

    const inShot08 = activeIndex === 7;
    const fadeIn = inShot08 ? clamp01(localProgress / 0.08) : 0;
    const alpha = inShot08 ? Math.max(0.25, fadeIn) : 0;

    g.visible = alpha > 0.01;
    sharedAlphaRef.current.value = alpha;
    edgeMatRef.current.opacity = 0.88 * alpha;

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

      {/* Interactive <a> Links on the Letterhead Sheet using the exact scale={0.5} + scale(2) sharpness pattern */}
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
              when pen-all engine merges with sheets-content.
            */}
            {contactRows.map((row, idx) => {
              const topPx = (204 + idx * 74) * 0.625;
              const leftPx = 204 * 0.625;
              const widthPx = 434 * 0.625;
              return (
                <div
                  key={row.id}
                  style={{
                    position: "absolute",
                    left: `${leftPx}px`,
                    top: `${topPx}px`,
                    width: `${widthPx}px`,
                    height: "36px",
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  <a
                    href={row.href}
                    target={row.external ? "_blank" : undefined}
                    rel={row.external ? "noreferrer" : undefined}
                    data-contact-link={row.id}
                    className="font-mono-label text-[13px] font-semibold text-[#111111] underline decoration-[#111111]/45 underline-offset-4 hover:text-[#B91C2E] hover:decoration-[#B91C2E] focus-visible:outline-2 focus-visible:outline-[#B91C2E] focus-visible:outline-offset-2 whitespace-nowrap px-1 py-1 min-h-[28px] inline-flex items-center"
                  >
                    {row.displayValue}
                  </a>
                </div>
              );
            })}
          </div>
        </Html>
      </group>
    </group>
  );
}
