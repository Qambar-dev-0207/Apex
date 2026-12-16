"use client";

import * as THREE from "three";
import { QR_SOURCE_URL } from "./contact";
import { EVIDENCE_ITEMS } from "./evidence";
import { BakedSheetResult } from "./inkPipeline";
import { bakeContactSheetInk, bakeEvidenceSheetInk } from "./inkSheetBakers";
import { encodeQrByteM } from "./qrMatrix";

interface BakedManifestSheetMeta {
  inkCoverageRatio: number;
  vramBytes: number;
  stainFile: string;
}

interface BakedManifest {
  vramBudgetMB: number;
  sheets: Record<string, BakedManifestSheetMeta>;
}

let manifestPromise: Promise<BakedManifest | null> | null = null;
const texLoader = typeof window !== "undefined" ? new THREE.TextureLoader() : null;

async function fetchManifest(): Promise<BakedManifest | null> {
  if (typeof window === "undefined") return null;
  if (!manifestPromise) {
    manifestPromise = fetch("/baked/manifest.json", { cache: "force-cache" })
      .then((r) => (r.ok ? (r.json() as Promise<BakedManifest>) : null))
      .catch(() => null);
  }
  return manifestPromise;
}

function loadTextureUrl(url: string, srgb: boolean): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    if (!texLoader) {
      reject(new Error("No TextureLoader on server"));
      return;
    }
    texLoader.load(
      url,
      (tex) => {
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = 4;
        tex.flipY = false;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      reject
    );
  });
}

/**
 * Loads build-time pre-baked RGBA8 sheet + stain PNGs from /baked/sheets/ on mobile
 * to avoid runtime canvas fibre/bleed baking on phones (0ms bake CPU).
 */
export async function loadPrebakedSheet(sheetKey: string): Promise<BakedSheetResult | null> {
  try {
    const manifest = await fetchManifest();
    const meta = manifest?.sheets?.[sheetKey];
    if (!meta) return null;

    const [inkTexture, stainTexture] = await Promise.all([
      loadTextureUrl(`/baked/sheets/${sheetKey}.png`, true),
      loadTextureUrl(`/baked/sheets/${meta.stainFile}`, false),
    ]);

    return {
      inkTexture,
      stainTexture,
      protectedRects: [],
      stainRects: [],
      overlapViolations: 0,
      inkCoverageRatio: meta.inkCoverageRatio,
      bakeMs: 0,
      vramBytes: meta.vramBytes,
      fallbackUsed: false,
    };
  } catch {
    return null;
  }
}

function dataTextureToPngDataUrl(tex: THREE.DataTexture): string {
  const img = tex.image as { width: number; height: number; data: Uint8Array };
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const pxCount = img.width * img.height;
  let rgba: Uint8ClampedArray<ArrayBuffer>;
  if (img.data.length === pxCount * 2) {
    rgba = new Uint8ClampedArray(pxCount * 4);
    for (let i = 0; i < pxCount; i++) {
      rgba[i * 4] = img.data[i * 2];
      rgba[i * 4 + 1] = img.data[i * 2 + 1];
      rgba[i * 4 + 2] = 0;
      rgba[i * 4 + 3] = 255;
    }
  } else {
    rgba = new Uint8ClampedArray(img.data);
  }
  const id = new ImageData(rgba, img.width, img.height);
  ctx.putImageData(id, 0, 0);
  return canvas.toDataURL("image/png");
}

/**
 * Exposed ONLY when ?bakeExport=1 is passed so `scripts/bake-assets.mjs --sheets`
 * can materialize build-time RGBA8 PNGs from the single-source TypeScript sheet bakers.
 */
export function registerBakedExportHook(): void {
  if (typeof window === "undefined") return;
  const win = window as unknown as {
    __APEX_EXPORT_BAKED_ASSETS__?: () => Promise<{
      files: Record<string, string>;
      meta: Record<string, BakedManifestSheetMeta>;
    }>;
  };
  win.__APEX_EXPORT_BAKED_ASSETS__ = async () => {
    const files: Record<string, string> = {};
    const meta: Record<string, BakedManifestSheetMeta> = {};

    for (const item of EVIDENCE_ITEMS) {
      const key = `shot07-${item.id}`;
      const res = await bakeEvidenceSheetInk(item, { drawPenMarks: true });
      const stainFile = `${key}-stain.png`;
      files[`${key}.png`] = dataTextureToPngDataUrl(res.inkTexture as THREE.DataTexture);
      files[stainFile] = dataTextureToPngDataUrl(res.stainTexture as THREE.DataTexture);
      meta[key] = {
        inkCoverageRatio: res.inkCoverageRatio,
        vramBytes: res.vramBytes,
        stainFile,
      };
      res.inkTexture.dispose();
      res.stainTexture.dispose();
    }

    const qr = encodeQrByteM(QR_SOURCE_URL);
    const contactRes = await bakeContactSheetInk(qr);
    files["shot08-contact.png"] = dataTextureToPngDataUrl(contactRes.inkTexture as THREE.DataTexture);
    files["shot08-contact-stain.png"] = dataTextureToPngDataUrl(
      contactRes.stainTexture as THREE.DataTexture
    );
    meta["shot08-contact"] = {
      inkCoverageRatio: contactRes.inkCoverageRatio,
      vramBytes: contactRes.vramBytes,
      stainFile: "shot08-contact-stain.png",
    };
    contactRes.inkTexture.dispose();
    contactRes.stainTexture.dispose();

    return { files, meta };
  };
}
