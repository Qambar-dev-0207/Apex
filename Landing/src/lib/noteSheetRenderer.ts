import * as THREE from "three";
import { EvidenceItem } from "./evidence";
import { QrMatrixResult } from "./qrMatrix";
import {
  CONTACT_CREDIT,
  CONTACT_LABEL,
  CONTACT_MARK,
  CONTACT_PHONE,
  CONTACT_STAMP,
  getContactRows,
} from "./contact";

export const NOTE_TEX_W = 1024;
export const NOTE_TEX_H = 688;

function configureCrispCanvasTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(" ");
  let line = "";
  let curY = y;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && line) {
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

/**
 * Computes dark ink pixel ratio (luminance < 110) inside a region of a rendered CanvasTexture.
 * Used directly by build/Playwright ink-coverage tests to prove no sheet renders blank (>1.5%).
 */
export function measureCanvasInkRatio(
  canvas: HTMLCanvasElement,
  region?: { x: number; y: number; w: number; h: number }
): number {
  const ctx = canvas.getContext("2d");
  if (!ctx) return 0;
  const rx = region?.x ?? 0;
  const ry = region?.y ?? 0;
  const rw = region?.w ?? canvas.width;
  const rh = region?.h ?? canvas.height;
  const data = ctx.getImageData(rx, ry, rw, rh).data;
  let ink = 0;
  const total = rw * rh;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum < 115) ink++;
  }
  return total > 0 ? ink / total : 0;
}

/**
 * Renders a crisp high-DPI Lab Notebook Evidence sheet texture (1024x688) from evidence.ts.
 * Header + large figure sit inside the top unobstructed y=[0..220] strip; full detail below.
 */
export function buildEvidenceSheetTexture(
  item: EvidenceItem,
  options?: { drawPenMarks?: boolean }
): { texture: THREE.CanvasTexture; canvas: HTMLCanvasElement } {
  const canvas = document.createElement("canvas");
  canvas.width = NOTE_TEX_W;
  canvas.height = NOTE_TEX_H;
  const ctx = canvas.getContext("2d")!;

  // 1. Cream paper background + subtle grain
  ctx.fillStyle = "#F4F1EA";
  ctx.fillRect(0, 0, NOTE_TEX_W, NOTE_TEX_H);

  // Subtle horizontal notebook rules
  ctx.strokeStyle = "#D2D6DC";
  ctx.lineWidth = 2;
  for (let ry = 180; ry <= 640; ry += 58) {
    ctx.beginPath();
    ctx.moveTo(96, ry);
    ctx.lineTo(NOTE_TEX_W - 44, ry);
    ctx.stroke();
  }

  // Left vertical margin rule (classic red-muted or charcoal archival margin)
  ctx.strokeStyle = "rgba(17, 17, 17, 0.25)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(96, 24);
  ctx.lineTo(96, NOTE_TEX_H - 24);
  ctx.stroke();

  // Punched binder holes on left margin
  for (const hy of [118, 344, 570]) {
    ctx.fillStyle = "#EAE5DA";
    ctx.strokeStyle = "#111111";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(48, hy, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Sheet outer border
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, NOTE_TEX_W - 8, NOTE_TEX_H - 8);

  // 2. Top Exposed Header Strip (y=24..88)
  ctx.fillStyle = "#EAE5DA";
  ctx.fillRect(102, 18, NOTE_TEX_W - 124, 62);
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 3;
  ctx.strokeRect(102, 18, NOTE_TEX_W - 124, 62);

  ctx.fillStyle = "#111111";
  ctx.font = '600 28px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textBaseline = "middle";
  ctx.fillText(item.sheetCode, 124, 50);

  ctx.fillStyle = "#33373E";
  ctx.font = '500 24px "IBM Plex Mono", ui-monospace, monospace';
  const srcW = ctx.measureText(item.sourceDoc).width;
  ctx.fillText(item.sourceDoc, NOTE_TEX_W - 44 - srcW, 50);

  // 3. Large Figure & Label inside exposed strip (y=98..210)
  ctx.fillStyle = "#111111";
  ctx.font = '700 84px Georgia, "Times New Roman", serif';
  ctx.textBaseline = "alphabetic";
  ctx.fillText(item.figure, 122, 174);
  const figW = ctx.measureText(item.figure).width;

  ctx.font = '600 44px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillStyle = "#111111";
  ctx.fillText(item.label, 146 + figW, 170);

  // Bold separator rule under figure
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(116, 206);
  ctx.lineTo(NOTE_TEX_W - 44, 206);
  ctx.stroke();

  // 4. Detail + Caveat Section (y=236..620)
  ctx.fillStyle = "#525760";
  ctx.font = '600 24px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillText("METHOD / SAMPLE COUNT / CAVEAT", 122, 256);

  ctx.fillStyle = "#111111";
  ctx.font = '500 38px "IBM Plex Mono", ui-monospace, monospace';
  const endY = drawWrappedText(ctx, item.detail, 122, 326, NOTE_TEX_W - 180, 58);

  // Optional static black-ink verification mark for final/active sheet state (no red on Shot 07)
  if (options?.drawPenMarks) {
    ctx.save();
    ctx.strokeStyle = "#111111";
    ctx.lineWidth = 4.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // Loose hand-drawn oval around the figure
    ctx.beginPath();
    ctx.ellipse(122 + figW * 0.5, 144, figW * 0.58 + 18, 52, -0.03, 0, Math.PI * 2);
    ctx.stroke();
    // Underline caveat
    const uY = Math.min(NOTE_TEX_H - 60, endY - 12);
    ctx.beginPath();
    ctx.moveTo(122, uY);
    ctx.quadraticCurveTo(420, uY + 8, NOTE_TEX_W - 160, uY - 2);
    ctx.stroke();
    // Verification tick in lower right corner
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(NOTE_TEX_W - 140, NOTE_TEX_H - 82);
    ctx.lineTo(NOTE_TEX_W - 114, NOTE_TEX_H - 54);
    ctx.lineTo(NOTE_TEX_W - 64, NOTE_TEX_H - 118);
    ctx.stroke();
    ctx.restore();
  }

  const texture = configureCrispCanvasTexture(canvas);
  return { texture, canvas };
}

/**
 * Renders Shot 08 Contact / Colophon Letterhead CanvasTexture (1024x688) from contact.ts + qrMatrix.ts.
 * Includes APEX mark, CONTACT label, author credit, mono row labels (values live in crisp <a> <Html>),
 * rotated ink rubber stamp, taped QR slip (with 4-module quiet zone), and Qambar flourish.
 */
export function buildContactSheetTexture(qr: QrMatrixResult): {
  texture: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
} {
  const canvas = document.createElement("canvas");
  canvas.width = NOTE_TEX_W;
  canvas.height = NOTE_TEX_H;
  const ctx = canvas.getContext("2d")!;

  // 1. Cream letterhead base + subtle archival grid
  ctx.fillStyle = "#F4F1EA";
  ctx.fillRect(0, 0, NOTE_TEX_W, NOTE_TEX_H);

  ctx.strokeStyle = "#DEDAD0";
  ctx.lineWidth = 1.5;
  for (let ry = 174; ry <= 624; ry += 56) {
    ctx.beginPath();
    ctx.moveTo(56, ry);
    ctx.lineTo(NOTE_TEX_W - 56, ry);
    ctx.stroke();
  }

  // Outer double colophon border
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, NOTE_TEX_W - 8, NOTE_TEX_H - 8);
  ctx.strokeStyle = "rgba(17, 17, 17, 0.22)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(18, 18, NOTE_TEX_W - 36, NOTE_TEX_H - 36);

  // 2. Top Letterhead Header (left: APEX mark + CONTACT; right: Rubber Stamp)
  ctx.fillStyle = "#111111";
  ctx.font = '800 56px "Archivo", system-ui, sans-serif';
  ctx.textBaseline = "alphabetic";
  ctx.fillText(CONTACT_MARK, 58, 92);

  const markW = ctx.measureText(CONTACT_MARK).width;
  ctx.fillStyle = "#111111";
  ctx.fillRect(58 + markW + 20, 56, 126, 36);
  ctx.fillStyle = "#F4F1EA";
  ctx.font = '600 20px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textBaseline = "middle";
  ctx.fillText(CONTACT_LABEL, 58 + markW + 34, 75);

  ctx.fillStyle = "#111111";
  ctx.font = '500 26px Georgia, "Times New Roman", serif';
  ctx.textBaseline = "alphabetic";
  ctx.fillText(CONTACT_CREDIT, 58, 140);

  // Bold colophon rule
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(58, 166);
  ctx.lineTo(656, 166);
  ctx.stroke();

  // 3. Left/Center Rows: Mono labels aligned cleanly with <Html> interactive <a> rows
  const rows = getContactRows(true);
  const rowStartY = 232;
  const rowStepY = 74;
  rows.forEach((row, i) => {
    const ry = rowStartY + i * rowStepY;
    ctx.fillStyle = "#4A4E57";
    ctx.font = '600 21px "IBM Plex Mono", ui-monospace, monospace';
    ctx.textBaseline = "alphabetic";
    ctx.fillText(row.label, 58, ry);

    // Subtle baseline underline beneath each contact row
    ctx.strokeStyle = "rgba(17, 17, 17, 0.16)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(58, ry + 18);
    ctx.lineTo(646, ry + 18);
    ctx.stroke();
  });

  // Phone intentionally unrendered unless owner populates CONTACT_PHONE
  if (CONTACT_PHONE) {
    ctx.fillStyle = "#4A4E57";
    ctx.font = '600 21px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillText("PHONE", 58, rowStartY + rows.length * rowStepY);
  }

  // 4. Rotated Rubber Stamp (Top Right)
  ctx.save();
  ctx.translate(822, 108);
  ctx.rotate(-0.085);
  ctx.fillStyle = "rgba(244, 241, 234, 0.96)";
  ctx.fillRect(-158, -42, 316, 84);
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 3.5;
  ctx.strokeRect(-158, -42, 316, 84);
  ctx.strokeStyle = "rgba(17, 17, 17, 0.55)";
  ctx.lineWidth = 1.25;
  ctx.setLineDash([6, 3]);
  ctx.strokeRect(-151, -35, 302, 70);
  ctx.setLineDash([]);

  ctx.fillStyle = "#111111";
  ctx.font = '700 17px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const stampParts = CONTACT_STAMP.split(" // ");
  ctx.fillText(stampParts[0] ?? CONTACT_STAMP, 0, -11);
  ctx.fillText(stampParts.slice(1).join(" // "), 0, 14);
  ctx.restore();

  // 5. Taped QR Slip (Bottom Right) — crisp black on cream, >= 4-module quiet zone
  const slipX = 702;
  const slipY = 236;
  const slipW = 264;
  const slipH = 312;

  ctx.save();
  // Hard ink offset shadow beneath taped slip
  ctx.fillStyle = "rgba(17, 17, 17, 0.14)";
  ctx.fillRect(slipX + 6, slipY + 6, slipW, slipH);

  ctx.fillStyle = "#F4F1EA";
  ctx.fillRect(slipX, slipY, slipW, slipH);
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 3;
  ctx.strokeRect(slipX, slipY, slipW, slipH);

  // QR matrix centered with strict 4-module quiet zone
  const modSize = 6; // (29 + 8) * 6 = 222px fits cleanly inside 264px slip
  const quiet = 4 * modSize;
  const qrBoxSize = qr.size * modSize + quiet * 2;
  const qrOriginX = slipX + Math.round((slipW - qrBoxSize) / 2);
  const qrOriginY = slipY + 18;

  ctx.fillStyle = "#F4F1EA";
  ctx.fillRect(qrOriginX, qrOriginY, qrBoxSize, qrBoxSize);
  ctx.fillStyle = "#111111";
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r * qr.size + c]) {
        ctx.fillRect(
          qrOriginX + quiet + c * modSize,
          qrOriginY + quiet + r * modSize,
          modSize,
          modSize
        );
      }
    }
  }

  ctx.fillStyle = "#111111";
  ctx.font = '600 15px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = "center";
  ctx.fillText("SCAN SOURCE REPO", slipX + slipW / 2, slipY + qrBoxSize + 36);
  ctx.fillStyle = "#4A4E57";
  ctx.font = '500 12px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillText("Qambar-dev-0207/Apex", slipX + slipW / 2, slipY + qrBoxSize + 58);

  // Translucent archival tape strips holding QR slip
  ctx.fillStyle = "rgba(216, 208, 188, 0.72)";
  ctx.strokeStyle = "rgba(17, 17, 17, 0.25)";
  ctx.lineWidth = 1.5;
  ctx.save();
  ctx.translate(slipX + 26, slipY + 4);
  ctx.rotate(-0.42);
  ctx.fillRect(-34, -10, 68, 20);
  ctx.strokeRect(-34, -10, 68, 20);
  ctx.restore();

  ctx.save();
  ctx.translate(slipX + slipW - 22, slipY + slipH - 4);
  ctx.rotate(-0.36);
  ctx.fillRect(-34, -10, 68, 20);
  ctx.strokeRect(-34, -10, 68, 20);
  ctx.restore();
  ctx.restore();

  // 6. Signature baseline + handwritten Qambar flourish (TODO(pen-engine): live-draw when pen-all merges)
  ctx.save();
  ctx.strokeStyle = "rgba(17, 17, 17, 0.4)";
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(58, 608);
  ctx.lineTo(430, 608);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#111111";
  ctx.font = 'italic 42px "Covered By Your Grace", Georgia, cursive';
  ctx.fillText("Qambar", 64, 594);

  // Ink pen flourish stroke under signature
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(64, 603);
  ctx.bezierCurveTo(165, 592, 265, 622, 368, 597);
  ctx.stroke();
  ctx.restore();

  const texture = configureCrispCanvasTexture(canvas);
  return { texture, canvas };
}

/**
 * Shared shader material for document-style sheet textures.
 * All sheets in a group reference the SAME uGroupAlpha uniform so overlapping fades are unified.
 */
export function createGroupDocumentSheetMaterial(
  map: THREE.Texture,
  sharedAlphaUniform: { value: number }
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uMap: { value: map },
      uGroupAlpha: sharedAlphaUniform,
      uLightDir: { value: new THREE.Vector3(0.42, 0.88, 0.42).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;

      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uGroupAlpha;
      uniform vec3 uLightDir;

      varying vec2 vUv;
      varying vec3 vNormal;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float ndl = dot(normalize(vNormal), normalize(uLightDir));
        vec3 col = tex.rgb;
        // Subtle directional paper edge hatch when side faces turn from light
        if (ndl < 0.42) {
          float h = step(0.84, fract((gl_FragCoord.x + gl_FragCoord.y) * 0.16));
          col = mix(col, vec3(0.07), h * 0.12);
        }
        gl_FragColor = vec4(col, uGroupAlpha);
        #include <colorspace_fragment>
      }
    `,
  });
}
