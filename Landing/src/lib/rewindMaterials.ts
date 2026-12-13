import * as THREE from "three";
import {
  REWIND_API_SLIP_STAMP,
  REWIND_API_SLIP_TITLE,
  REWIND_ARC_LABEL,
  REWIND_NODE_LABELS,
  REWIND_SCRAP_TEXT,
  REWIND_TARGET_TAB,
} from "./rewind";

function makeTex(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Working damaged sheet shader: supports both organic crimson ink bleed (uBleed)
 * AND noise-displaced jagged tear discard (uTear) + harsh->warm desaturation/flicker.
 */
export function createDamagedTearSheetMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: {
      uPaperColor: { value: new THREE.Color("#F4F1EA") },
      uInkColor: { value: new THREE.Color("#111111") },
      uRedColor: { value: new THREE.Color("#B91C2E") },
      uRedEdgeColor: { value: new THREE.Color("#7D101D") },
      uBleed: { value: 1.0 },
      uTear: { value: 0.0 },
      uDesat: { value: 1.0 },
      uFlicker: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vNormal;
      void main() {
        vLocalPos = position;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uPaperColor;
      uniform vec3 uInkColor;
      uniform vec3 uRedColor;
      uniform vec3 uRedEdgeColor;
      uniform float uBleed;
      uniform float uTear;
      uniform float uDesat;
      uniform float uFlicker;

      varying vec3 vLocalPos;
      varying vec3 vNormal;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        // Noise-displaced jagged diagonal tear discard across the sheet
        float jag = (vnoise(vLocalPos.xz * 7.5) - 0.5) * 0.42 + (vnoise(vLocalPos.xz * 19.0) - 0.5) * 0.14;
        float sweep = (vLocalPos.x / 3.2 + 0.5) * 0.68 + (vLocalPos.z / 2.15 + 0.5) * 0.32 + jag;
        float cutoff = mix(-0.35, 1.38, uTear);
        if (uTear > 0.005 && sweep < cutoff) {
          discard;
        }

        // Ruled notebook ink guidelines
        float grain = vnoise(vLocalPos.xz * 26.0) * 0.04 - 0.02;
        vec3 col = uPaperColor + vec3(grain);
        if (vNormal.y > 0.7) {
          float ruleDist = abs(fract(vLocalPos.z * 3.8) - 0.5);
          float ruleMask = 1.0 - smoothstep(0.0, 0.045, ruleDist);
          col = mix(col, vec3(0.80, 0.82, 0.85), ruleMask * 0.35);
        }

        // Jagged crack lines radiating from failed Node 4 (x=0.52, z=0) when broken
        vec2 cDelta = vLocalPos.xz - vec2(0.52, 0.0);
        float cAngle = atan(cDelta.y, cDelta.x);
        float cDist = length(cDelta);
        float radialSpoke = abs(sin(cAngle * 5.0 + vnoise(vLocalPos.xz * 9.0) * 2.2));
        float crack = (1.0 - smoothstep(0.0, 0.035, radialSpoke)) * (1.0 - smoothstep(0.1, 0.88, cDist));
        col = mix(col, uInkColor, crack * uBleed * 0.75);

        // Darkened torn edge rim during tear discard
        float rimDist = abs(sweep - cutoff);
        if (uTear > 0.005 && rimDist < 0.045) {
          col = mix(col, uInkColor, 0.85);
        }

        // Organic crimson ink bleed from failing node (retracts before tear)
        if (uBleed > 0.005) {
          float n = vnoise(vLocalPos.xz * 3.5) * 0.52;
          float field = cDist - n;
          float thresh = mix(-0.35, 1.35, uBleed);
          float fillMask = 1.0 - smoothstep(thresh - 0.03, thresh + 0.015, field);
          vec3 spill = mix(uRedColor, uRedEdgeColor, clamp(vnoise(vLocalPos.xz * 12.0) * 0.2, 0.0, 1.0));
          col = mix(col, spill, fillMask * 0.92);
        }

        // Subtle cool desaturation + harsh stepped lamp flicker while broken (no pure white/grey wash on text)
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        vec3 desatCol = mix(col, vec3(lum * 0.96, lum * 0.97, lum * 1.01), uDesat * 0.38);
        col = desatCol * uFlicker;

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Clean copied SNAP 03 sheet texture (drawn with frozen clean rules + node footprints + SNAP 03 stamp).
 */
export function buildCleanSnap03Texture(): { texture: THREE.CanvasTexture; canvas: HTMLCanvasElement } {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 688;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#F4F1EA";
  ctx.fillRect(0, 0, 1024, 688);

  ctx.strokeStyle = "#D2D6DC";
  ctx.lineWidth = 2;
  for (let ry = 120; ry <= 640; ry += 56) {
    ctx.beginPath();
    ctx.moveTo(44, ry);
    ctx.lineTo(980, ry);
    ctx.stroke();
  }

  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 1016, 680);

  // Header & SNAP 03 stamp
  ctx.fillStyle = "#111111";
  ctx.font = '700 22px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillText("RESTORED COPY // SNAP 03", 48, 56);

  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 3;
  ctx.strokeRect(750, 26, 224, 46);
  ctx.font = '700 20px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillText(`CKPT ${REWIND_TARGET_TAB} CLEAN`, 768, 56);

  // 5 Task-graph footprints & dependency backbone in clean black ink
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(160, 344);
  ctx.lineTo(864, 344);
  ctx.stroke();

  const xs = [160, 336, 512, 688, 864];
  REWIND_NODE_LABELS.forEach((lbl, i) => {
    ctx.fillStyle = "#F4F1EA";
    ctx.fillRect(xs[i] - 58, 294, 116, 100);
    ctx.strokeStyle = "#111111";
    ctx.lineWidth = 3;
    ctx.strokeRect(xs[i] - 58, 294, 116, 100);

    // Hatched ground shadow around each block base
    ctx.strokeStyle = "rgba(17,17,17,0.35)";
    ctx.lineWidth = 1.5;
    for (let h = -44; h <= 44; h += 10) {
      ctx.beginPath();
      ctx.moveTo(xs[i] + h, 394);
      ctx.lineTo(xs[i] + h + 14, 412);
      ctx.stroke();
    }

    ctx.fillStyle = "#111111";
    ctx.font = '600 18px "IBM Plex Mono", ui-monospace, monospace';
    ctx.textAlign = "center";
    ctx.fillText(lbl, xs[i], 438);
  });
  ctx.textAlign = "left";

  ctx.fillStyle = "#33373E";
  ctx.font = '500 20px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillText("src/calc.py : def add(a, b): return a + b", 48, 636);

  return { texture: makeTex(canvas), canvas };
}

/**
 * Ragged "torn edit" paper scrap texture bearing the real SyntaxError line from rewind.ts.
 */
export function buildTornScrapTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 176;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#F4F1EA";
  ctx.fillRect(0, 0, 384, 176);

  // Ragged red-stained tear edge
  ctx.fillStyle = "rgba(185, 28, 46, 0.14)";
  ctx.fillRect(0, 0, 384, 24);
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 376, 168);

  const lines = REWIND_SCRAP_TEXT.split("\n");
  ctx.fillStyle = "#B91C2E";
  ctx.font = '700 24px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillText("TORN EDIT", 18, 44);
  ctx.fillStyle = "#111111";
  ctx.font = '600 25px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillText(lines[0] ?? "", 18, 92);
  ctx.fillStyle = "#B91C2E";
  ctx.fillText(lines[1] ?? "", 18, 134);

  return makeTex(canvas);
}

/**
 * Desk-edge "external API call" slip stamped NOT SNAPSHOTTED (proving scope limits visually).
 */
export function buildExternalApiSlipTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 440;
  canvas.height = 200;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#EAE5DA";
  ctx.fillRect(0, 0, 440, 200);
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 432, 192);

  // Pin / tape strip top edge
  ctx.fillStyle = "rgba(210, 202, 184, 0.85)";
  ctx.fillRect(160, 0, 120, 20);

  ctx.fillStyle = "#111111";
  ctx.font = '700 24px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillText(REWIND_API_SLIP_TITLE, 24, 62);

  // Crisp boxed NOT SNAPSHOTTED rubber stamp
  ctx.save();
  ctx.translate(220, 132);
  ctx.rotate(-0.04);
  ctx.fillStyle = "#F4F1EA";
  ctx.fillRect(-168, -32, 336, 64);
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 3.5;
  ctx.strokeRect(-168, -32, 336, 64);
  ctx.fillStyle = "#111111";
  ctx.font = '700 26px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(REWIND_API_SLIP_STAMP, 0, 1);
  ctx.restore();

  return makeTex(canvas);
}

/**
 * Stack index tab texture ("01".."04"); tab "03" is ringed in pencil!
 */
export function buildTabTexture(label: string, ringed: boolean): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 96;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = ringed ? "#F4F1EA" : "#EAE5DA";
  ctx.fillRect(0, 0, 128, 96);
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 92);

  ctx.fillStyle = "#111111";
  ctx.font = '700 38px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 64, 50);

  if (ringed) {
    ctx.strokeStyle = "#525760";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(64, 48, 46, 32, -0.1, 0, Math.PI * 2);
    ctx.stroke();
  }

  return makeTex(canvas);
}

/**
 * Floating "shutil.copy2()" arc label badge.
 */
export function buildArcBadgeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 76;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#111111";
  ctx.fillRect(0, 0, 320, 76);
  ctx.strokeStyle = "#F4F1EA";
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, 312, 68);
  ctx.fillStyle = "#F4F1EA";
  ctx.font = '700 28px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(REWIND_ARC_LABEL, 160, 39);

  return makeTex(canvas);
}
