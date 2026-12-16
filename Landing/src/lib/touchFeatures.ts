"use client";

import { CONTACT_PHONE, QR_SOURCE_URL, getContactEmail, getContactRows } from "./contact";
import { getMotionMode } from "./motionMode";
import { REPO_URL } from "./shots";

/**
 * Triggers Android haptic vibration cleanly if supported and Calm Motion is off.
 * No-ops safely on iOS / desktop / prefers-reduced-motion.
 */
export function triggerHapticPulse(pattern: number | number[]): void {
  if (typeof navigator === "undefined" || getMotionMode().calmMotion) return;
  try {
    if (typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern);
    }
  } catch {
    // Blocked prior to user gesture or unsupported browser
  }
}

/**
 * Invokes Web Share API on mobile touch browsers with automatic clipboard fallback.
 */
export async function shareOrCopyCommand(
  command: string
): Promise<"shared" | "copied" | "failed"> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: "APEX CLI — Local-First Agent Harness",
        text: command,
        url: REPO_URL,
      });
      return "shared";
    } catch (err) {
      // Fall through to clipboard unless user explicitly cancelled Share sheet
      if (err instanceof Error && err.name === "AbortError") {
        return "failed";
      }
    }
  }

  try {
    await navigator.clipboard.writeText(command);
    return "copied";
  } catch {
    return "failed";
  }
}

/**
 * Builds RFC 6350 vCard payload exclusively from verified owner fields in contact.ts.
 * Phone stays omitted while CONTACT_PHONE === null.
 */
export function buildOwnerVCardString(isClient: boolean): string {
  const rows = getContactRows(isClient);
  const email = isClient ? getContactEmail() : "work.qambar@gmail.com";
  const portfolioRow = rows.find((r) => r.id === "portfolio");
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "FN:Mohammed Qambar Syed",
    "N:Syed;Mohammed Qambar;;;",
    ...(CONTACT_PHONE ? [`TEL;TYPE=CELL:${CONTACT_PHONE}`] : []),
    `EMAIL;TYPE=INTERNET:${email}`,
    `URL:${portfolioRow?.href ?? QR_SOURCE_URL}`,
    `NOTE:APEX Local-First Agent Harness (${REPO_URL})`,
    "END:VCARD",
  ];
  return lines.join("\r\n");
}

export function downloadOwnerVCard(isClient: boolean): void {
  if (typeof document === "undefined") return;
  const vcf = buildOwnerVCardString(isClient);
  const blob = new Blob([vcf], { type: "text/vcard;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "apex-qambar.vcf";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
