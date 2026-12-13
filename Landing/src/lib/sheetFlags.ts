/**
 * Per-shot feature flags for the 3D sheet content on Shots 06, 07, and 08.
 * Can be toggled directly here or overridden in QA via `?sheets=06,07,08` or `?sheets=none`.
 */
export interface ShotContentFlags {
  shot06: boolean;
  shot07: boolean;
  shot08: boolean;
}

export const DEFAULT_SHOT_CONTENT_FLAGS: ShotContentFlags = {
  shot06: true,
  shot07: true,
  shot08: true,
};

export function resolveShotContentFlags(search?: string): ShotContentFlags {
  const src =
    search !== undefined
      ? search
      : typeof window !== "undefined"
      ? window.location.search
      : "";

  if (!src) return DEFAULT_SHOT_CONTENT_FLAGS;
  const params = new URLSearchParams(src);
  const raw = params.get("sheets");
  if (!raw) return DEFAULT_SHOT_CONTENT_FLAGS;

  const set = new Set(
    raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  if (set.has("none")) {
    return { shot06: false, shot07: false, shot08: false };
  }
  return {
    shot06: set.has("06") || set.has("6"),
    shot07: set.has("07") || set.has("7"),
    shot08: set.has("08") || set.has("8"),
  };
}
