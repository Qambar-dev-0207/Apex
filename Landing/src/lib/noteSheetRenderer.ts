import * as THREE from "three";
import { EvidenceItem } from "./evidence";

export const NOTE_TEX_W = 1024;
export const NOTE_TEX_H = 688;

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

  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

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
