import * as THREE from "three";
import { getPerfFlags } from "./perfFlags";
import { PAGE_H, RULE_FIRST_Y, RULE_PITCH } from "./sheetTemplate";
import { SEMANTIC_TOKENS, srgbHexToLinearColor } from "./tokens";

/**
 * Composite shader material for inked notebook sheets:
 * - Procedural cream archival paper grain (#F4F1EA) + exact horizontal ruled baselines matching RULE_FIRST_Y/RULE_PITCH
 * - Optical multiply-style blend for RG8 Ink Texture (R=coverage, G=density dry-edge/saturation) in blue-black (#1B2436)
 * - Optional semantic crimson ink zone (ONLY where flagged, e.g., Shot 06 torn scraps)
 * - Optional scroll-driven RG8 Stain Decal (uStainReveal 0..1)
 * - Optional taped cream label / punched holes rendered cleanly onto substrate
 */
export function createInkNotebookMaterial(options: {
  sharedAlphaUniform: { value: number };
  inkColorHex?: string;
  semanticRedRegion?: { yMinUv: number; yMaxUv?: number; labelBandMaxUv?: number };
  ruledPaper?: boolean;
  punchedMargin?: boolean;
  topFaceNormal?: [number, number, number];
  tapedContactLabelBoxUv?: { x0: number; y0: number; x1: number; y1: number };
}): THREE.ShaderMaterial {
  const firstRuleV = 1.0 - RULE_FIRST_Y / PAGE_H;
  const pitchV = RULE_PITCH / PAGE_H;

  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uInkTex: { value: null },
      uStainTex: { value: null },
      uHasInk: { value: 0.0 },
      uHasStain: { value: 0.0 },
      uStainReveal: { value: 1.0 },
      uGroupAlpha: options.sharedAlphaUniform,
      uPaperColor: { value: srgbHexToLinearColor(SEMANTIC_TOKENS.paper.base) },
      uInkColor: { value: srgbHexToLinearColor(options.inkColorHex ?? SEMANTIC_TOKENS.ink.primary) },
      uRedInkColor: { value: srgbHexToLinearColor(SEMANTIC_TOKENS.red.ink) },
      uUseRedSplit: { value: options.semanticRedRegion ? 1.0 : 0.0 },
      uRedYMin: { value: options.semanticRedRegion?.yMinUv ?? 1.0 },
      uRedYMaxLow: { value: options.semanticRedRegion?.labelBandMaxUv ?? 0.34 },
      uRuled: { value: options.ruledPaper !== false ? 1.0 : 0.0 },
      uPunched: { value: options.punchedMargin ? 1.0 : 0.0 },
      uFirstRuleV: { value: firstRuleV },
      uPitchV: { value: pitchV },
      uLightDir: { value: new THREE.Vector3(0.42, 0.88, 0.42).normalize() },
      uGrainWeight: { value: getPerfFlags().off.grain ? 0.0 : 1.0 },
      uSketchWeight: { value: getPerfFlags().off.sketch ? 0.0 : 1.0 },
      uInkEnable: { value: getPerfFlags().off.ink ? 0.0 : 1.0 },
      uTopAxis: {
        value: new THREE.Vector3(
          ...(options.topFaceNormal ?? ([0, 1, 0] as [number, number, number]))
        ).normalize(),
      },
      uTapedLabelRect: {
        value: options.tapedContactLabelBoxUv
          ? new THREE.Vector4(
              options.tapedContactLabelBoxUv.x0,
              options.tapedContactLabelBoxUv.y0,
              options.tapedContactLabelBoxUv.x1,
              options.tapedContactLabelBoxUv.y1
            )
          : new THREE.Vector4(-1, -1, -1, -1),
      },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vLocalNormal;

      void main() {
        vUv = uv;
        vLocalNormal = normal;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uInkTex;
      uniform sampler2D uStainTex;
      uniform float uHasInk;
      uniform float uHasStain;
      uniform float uStainReveal;
      uniform float uGroupAlpha;
      uniform vec3 uPaperColor;
      uniform vec3 uInkColor;
      uniform vec3 uRedInkColor;
      uniform float uUseRedSplit;
      uniform float uRedYMin;
      uniform float uRedYMaxLow;
      uniform float uRuled;
      uniform float uPunched;
      uniform float uFirstRuleV;
      uniform float uPitchV;
      uniform vec3 uLightDir;
      uniform float uGrainWeight;
      uniform float uSketchWeight;
      uniform float uInkEnable;
      uniform vec3 uTopAxis;
      uniform vec4 uTapedLabelRect;

      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vLocalNormal;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      void main() {
        float isTopFace = dot(normalize(vLocalNormal), uTopAxis);

        // 1. Cream archival paper base (#F4F1EA) + fine fibre tooth
        float grain = uGrainWeight > 0.5 ? (hash21(floor(vUv * vec2(512.0, 344.0))) - 0.5) * 0.022 : 0.0;
        vec3 paper = uPaperColor + vec3(grain);

        // 2. Crisp horizontal ruled lines matched identically to RULE_FIRST_Y / RULE_PITCH
        if (uRuled > 0.5 && isTopFace > 0.55) {
          float k = floor((uFirstRuleV - vUv.y) / uPitchV + 0.5);
          if (k >= -0.5 && k <= 9.5) {
            float ruleY = uFirstRuleV - k * uPitchV;
            float dy = abs(vUv.y - ruleY);
            float lineMask = 1.0 - smoothstep(0.0008, 0.0022, dy);
            if (vUv.x > 0.094 && vUv.x < 0.96) {
              paper = mix(paper, vec3(0.64, 0.68, 0.75), lineMask * 0.65);
            }
          }
          // Vertical archival margin line at MARGIN_X (x = 96 / 1024 = 0.09375)
          if (uPunched > 0.5) {
            float dxm = abs(vUv.x - 0.09375);
            float mMask = 1.0 - smoothstep(0.0008, 0.0020, dxm);
            paper = mix(paper, vec3(0.46, 0.44, 0.41), mMask * 0.48);
          }
        }

        // 3. Optional Taped Paper Label Substrate (Shot 08 CONTACT replacing old black bar)
        if (uTapedLabelRect.x >= 0.0 && isTopFace > 0.55) {
          vec2 cCenter = 0.5 * (uTapedLabelRect.xy + uTapedLabelRect.zw);
          vec2 rel = vUv - cCenter;
          float ang = 0.025;
          vec2 rUv = vec2(rel.x * cos(ang) - rel.y * sin(ang), rel.x * sin(ang) + rel.y * cos(ang)) + cCenter;
          if (rUv.x >= uTapedLabelRect.x && rUv.x <= uTapedLabelRect.z && rUv.y >= uTapedLabelRect.y && rUv.y <= uTapedLabelRect.w) {
            paper = vec3(0.75, 0.79, 0.90);
            float edge = min(min(rUv.x - uTapedLabelRect.x, uTapedLabelRect.z - rUv.x), min(rUv.y - uTapedLabelRect.y, uTapedLabelRect.w - rUv.y));
            if (edge < 0.0035) paper = mix(paper, uInkColor, 0.55);
          }
        }

        vec3 col = paper;

        vec2 inkUv = vec2(vUv.x, 1.0 - vUv.y);

        // 4. Composite Ink Stain Decals (grow in cleanly via uStainReveal 0..1)
        if (uInkEnable > 0.5 && uHasStain > 0.5 && uStainReveal > 0.005 && isTopFace > 0.55) {
          vec2 stain = texture2D(uStainTex, inkUv).rg;
          float stCov = stain.r * smoothstep(0.0, 1.0, uStainReveal);
          float stDense = mix(0.75, 1.25, stain.g);
          vec3 stTint = clamp(uInkColor * (1.0 / max(stDense, 0.72)), vec3(0.02), vec3(0.95));
          col *= mix(vec3(1.0), stTint / max(paper, vec3(0.05)), stCov * 0.88);
        }

        // 5. Composite Semantic Baked Ink + Chisel Highlighter (optical multiply, mipmap-safe RGBA8!)
        if (uInkEnable > 0.5 && uHasInk > 0.5 && isTopFace > 0.55) {
          vec4 ink = texture2D(uInkTex, inkUv);
          col *= ink.rgb;
          if (uUseRedSplit > 0.5 && (vUv.y > uRedYMin || vUv.y < uRedYMaxLow) && ink.a > 0.02) {
            col = mix(col, uRedInkColor, ink.a * 0.9);
          }
        }

        // 6. Subtle directional side-face paper hatching
        float ndl = dot(normalize(vNormal), normalize(uLightDir));
        if (uSketchWeight > 0.5 && ndl < 0.42) {
          float h = step(0.84, fract((gl_FragCoord.x + gl_FragCoord.y) * 0.16));
          col = mix(col, vec3(0.08, 0.10, 0.15), h * 0.12);
        }

        gl_FragColor = vec4(col, uGroupAlpha);
        #include <colorspace_fragment>
      }
    `,
  });
}
