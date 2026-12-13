"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Desktop-only lightweight fountain pen-nib follower.
 * Automatically disabled on touch devices, prefers-reduced-motion, or narrow screens.
 */
export default function PenNibCursor({ disabled }: { disabled?: boolean }) {
  const cursorRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  const [hoverInteractive, setHoverInteractive] = useState(false);

  useEffect(() => {
    if (disabled) return;
    const finePointer = window.matchMedia("(pointer: fine) and (hover: hover)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!finePointer.matches || reduced.matches || window.innerWidth < 768) {
      return;
    }

    const rafInit = requestAnimationFrame(() => setActive(true));

    let targetX = -100;
    let targetY = -100;
    let curX = -100;
    let curY = -100;
    let rafId = 0;

    const onMove = (e: MouseEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      const el = e.target as HTMLElement | null;
      const hit = Boolean(el?.closest("a, button, input, [role='tab']"));
      setHoverInteractive(hit);
    };

    const tick = () => {
      curX += (targetX - curX) * 0.42;
      curY += (targetY - curY) * 0.42;
      if (cursorRef.current) {
        cursorRef.current.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
      }
      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafInit);
      cancelAnimationFrame(rafId);
      window.removeEventListener("mousemove", onMove);
    };
  }, [disabled]);

  if (!active || disabled) return null;

  return (
    <div
      ref={cursorRef}
      aria-hidden="true"
      className="fixed top-0 left-0 z-[70] pointer-events-none select-none will-change-transform hidden md:block"
      style={{ transform: "translate3d(-100px, -100px, 0)" }}
    >
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        className={`transition-transform duration-150 ${
          hoverInteractive ? "scale-110" : "scale-100"
        }`}
      >
        <path
          d="M3 3 L19 10 L13 13 L10 19 Z"
          fill="#F4F1EA"
          stroke="#111111"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <line x1="3" y1="3" x2="11" y2="11" stroke="#111111" strokeWidth="1.2" />
        <circle
          cx="3"
          cy="3"
          r={hoverInteractive ? "2.6" : "1.8"}
          fill={hoverInteractive ? "#B91C2E" : "#111111"}
        />
      </svg>
    </div>
  );
}
