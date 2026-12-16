import * as THREE from "three";
import { getPerfFlags } from "./perfFlags";

const NOISE_GLSL = /* glsl */ `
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

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    v += amp * vnoise(p);
    p *= 2.04;
    amp *= 0.5;
  }
  return v;
}
`;

/**
 * Paper sheet material with procedural grain, ballpoint cross-hatching in low light,
 * and fragment noise-threshold crimson bleed (uBleed 0..1) centered on Node 4.
 */
export function createSketchPaperMaterial(options?: {
  bleedEnabled?: boolean;
  tintHex?: string;
}): THREE.ShaderMaterial {
  const baseColor = new THREE.Color(options?.tintHex ?? "#F4F1EA");
  return new THREE.ShaderMaterial({
    uniforms: {
      uPaperColor: { value: baseColor },
      uInkColor: { value: new THREE.Color("#111111") },
      uRedColor: { value: new THREE.Color("#B91C2E") },
      uRedEdgeColor: { value: new THREE.Color("#7D101D") },
      uLightDir: { value: new THREE.Vector3(0.45, 0.85, 0.45).normalize() },
      uBleed: { value: 0 },
      uBleedOrigin: { value: new THREE.Vector2(0.52, 0.0) },
      uBleedEnabled: { value: options?.bleedEnabled ? 1.0 : 0.0 },
      uStepTime: { value: 0 },
      uGrainWeight: { value: getPerfFlags().off.grain ? 0.0 : 1.0 },
      uSketchWeight: { value: getPerfFlags().off.sketch ? 0.0 : 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vLocalPos;
      varying vec2 vUv;

      void main() {
        vUv = uv;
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
      uniform vec3 uLightDir;
      uniform float uBleed;
      uniform vec2 uBleedOrigin;
      uniform float uBleedEnabled;
      uniform float uStepTime;
      uniform float uGrainWeight;
      uniform float uSketchWeight;

      varying vec3 vNormal;
      varying vec3 vLocalPos;
      varying vec2 vUv;

      ${NOISE_GLSL}

      void main() {
        // Fine tooth paper grain (high-frequency subtle cream fiber variation)
        float grain = uGrainWeight > 0.5 ? (vnoise(vLocalPos.xz * 26.0) * 0.04 - 0.02) : 0.0;
        vec3 col = uPaperColor + vec3(grain);

        // Directional flat toon light + procedural diagonal ballpoint hatch in shadow
        float ndl = dot(normalize(vNormal), normalize(uLightDir));
        if (uSketchWeight > 0.5) {
          if (ndl < 0.48) {
            float hatch1 = step(0.84, fract((gl_FragCoord.x + gl_FragCoord.y) * 0.14));
            col = mix(col, uInkColor, hatch1 * 0.14);
          }
          if (ndl < 0.20) {
            float hatch2 = step(0.84, fract((gl_FragCoord.x - gl_FragCoord.y) * 0.14));
            col = mix(col, uInkColor, hatch2 * 0.12);
          }
        }

        // Ruled subtle notebook horizontal lines on top paper face
        if (vNormal.y > 0.7) {
          float ruleDist = abs(fract(vLocalPos.z * 3.8) - 0.5);
          float ruleMask = 1.0 - smoothstep(0.0, 0.045, ruleDist);
          col = mix(col, vec3(0.82, 0.84, 0.86), ruleMask * 0.35);
        }

        // Shot 05/06 organic red ink capillary bleed driven by scroll uniform uBleed
        if (uBleedEnabled > 0.5 && uBleed > 0.005) {
          vec2 delta = vLocalPos.xz - uBleedOrigin;
          float dist = length(delta);
          float organicNoise = fbm(vLocalPos.xz * 3.4 + vec2(1.7, 3.1));
          float field = dist - organicNoise * 0.68;
          float threshold = mix(-0.42, 1.55, uBleed);
          float fillMask = 1.0 - smoothstep(threshold - 0.03, threshold + 0.015, field);
          float rimMask = smoothstep(threshold - 0.10, threshold - 0.02, field) * fillMask;
          // Crisp ballpoint crosshatch texture inside red spill
          float inkTex = vnoise(vLocalPos.xz * 14.0) * 0.14;
          vec3 spillCol = mix(uRedColor, uRedEdgeColor, clamp(rimMask + inkTex, 0.0, 1.0));
          col = mix(col, spillCol, fillMask * 0.94);
        }

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Ballpoint sketch material for the 5 extruded DAG node blocks (supports solid ink / planned / crimson state).
 */
export function createSketchNodeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uFillColor: { value: new THREE.Color("#EAE5DA") },
      uInkColor: { value: new THREE.Color("#111111") },
      uLightDir: { value: new THREE.Vector3(0.45, 0.85, 0.45).normalize() },
      uInkFillAmount: { value: 0.0 },
      uGrainWeight: { value: getPerfFlags().off.grain ? 0.0 : 1.0 },
      uSketchWeight: { value: getPerfFlags().off.sketch ? 0.0 : 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vLocalPos;

      void main() {
        vLocalPos = position;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uFillColor;
      uniform vec3 uInkColor;
      uniform vec3 uLightDir;
      uniform float uInkFillAmount;
      uniform float uGrainWeight;
      uniform float uSketchWeight;

      varying vec3 vNormal;
      varying vec3 vLocalPos;

      ${NOISE_GLSL}

      void main() {
        float grain = uGrainWeight > 0.5 ? (vnoise(vLocalPos.xy * 24.0 + vLocalPos.z * 14.0) * 0.018) : 0.0;
        vec3 col = uFillColor + vec3(grain * (1.0 - uInkFillAmount * 0.65));

        float ndl = dot(normalize(vNormal), normalize(uLightDir));
        // Double ballpoint hatching on shadow faces
        if (uSketchWeight > 0.5) {
          if (ndl < 0.55) {
            float h1 = step(0.80, fract((gl_FragCoord.x + gl_FragCoord.y) * 0.16));
            col = mix(col, uInkColor, h1 * (0.28 + 0.3 * (1.0 - uInkFillAmount)));
          }
          if (ndl < 0.25) {
            float h2 = step(0.80, fract((gl_FragCoord.x - gl_FragCoord.y) * 0.16));
            col = mix(col, uInkColor, h2 * 0.25);
          }
        }

        // Highlights slightly brighter cream on black committed ink so edges read clearly
        if (uInkFillAmount > 0.5 && ndl > 0.65) {
          col = mix(col, vec3(0.22, 0.22, 0.24), 0.22);
        }

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Time-stepped (~8fps) wobbly ink outline ShaderMaterial for edgesGeometry line segments.
 */
export function createWobblyInkMaterial(
  colorHex = "#111111",
  opacity = 1.0
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: opacity < 1.0,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uStepTime: { value: 0 },
      uWobbleAmp: { value: getPerfFlags().off.sketch ? 0.0 : 0.0055 },
    },
    vertexShader: /* glsl */ `
      uniform float uStepTime;
      uniform float uWobbleAmp;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        // Stepped ~8fps micro line boil (never smooth oscillation)
        float n = hash31(floor(position * 8.0) + vec3(uStepTime * 3.7));
        vec3 offset = vec3(
          (n - 0.5) * uWobbleAmp,
          (fract(n * 17.3) - 0.5) * uWobbleAmp * 0.6,
          (fract(n * 31.7) - 0.5) * uWobbleAmp
        );
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position + offset, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;

      void main() {
        gl_FragColor = vec4(uColor, uOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Custom derived MeshBasicMaterial for Troika SDF <Text> on the Shot 01 top sheet.
 * Reveals characters left-to-right along the baseline using an ink-absorption noise threshold
 * driven purely by uReveal (0..1.25).
 */
export function createInkTextRevealMaterial(
  colorHex: string,
  xMin = 0.0,
  xMax = 2.6
): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    toneMapped: false,
  });

  const uniforms = {
    uReveal: { value: 0.0 },
    uXMin: { value: xMin },
    uXMax: { value: xMax },
  };
  mat.userData.revealUniforms = uniforms;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uReveal = uniforms.uReveal;
    shader.uniforms.uXMin = uniforms.uXMin;
    shader.uniforms.uXMax = uniforms.uXMax;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec2 vSheetTextXY;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vSheetTextXY = position.xy;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uReveal;
        uniform float uXMin;
        uniform float uXMax;
        varying vec2 vSheetTextXY;

        float inkTextHash(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }

        float inkTextNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = inkTextHash(i);
          float b = inkTextHash(i + vec2(1.0, 0.0));
          float c = inkTextHash(i + vec2(0.0, 1.0));
          float d = inkTextHash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }`
      )
      .replace(
        "#include <dithering_fragment>",
        `
        float xRange = max(0.05, uXMax - uXMin);
        float xNorm = clamp((vSheetTextXY.x - uXMin) / xRange, 0.0, 1.0);
        float soakNoise = (inkTextNoise(vSheetTextXY * 26.0) - 0.5) * 0.16;
        float front = xNorm + soakNoise;
        float revealAlpha = 1.0 - smoothstep(uReveal - 0.09, uReveal + 0.03, front);
        if (uReveal >= 1.18) revealAlpha = 1.0;
        gl_FragColor.a *= revealAlpha;
        #include <dithering_fragment>`
      );
  };

  return mat;
}
