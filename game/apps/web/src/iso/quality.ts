import type { Quality } from "./post.js";

// Graphics tiers for the iso view (loop 1, perf critic 2 and art critic 1). Native renders at the device ratio and is
// the default: the old medium cap (1.25 on a 1.5 screen) saved nothing measurable on the 780M and its 1.2x stretch was
// the blur. Low (backing store at 1x) is the only reduced tier, for battery; a middle tier must cut shading, never
// resample by a non-integer factor.
export type GfxTier = "low" | "native";
export const GFX_TIERS: readonly GfxTier[] = ["low", "native"];
export const DEFAULT_TIER: GfxTier = "native";

export interface TierSpec {
  dprCap: number;
  // Quality of the post chain (levels without a forge set).
  post: Quality;
  moonShadow: number;
}

export const TIERS: Record<GfxTier, TierSpec> = {
  low: { dprCap: 1, post: "low", moonShadow: 1024 },
  native: { dprCap: 3, post: "high", moonShadow: 2048 },
};

// The old names in saved settings and bookmarked URLs: medium and high were both full-size in practice.
export function asTier(v: unknown): GfxTier | undefined {
  if (v === "low") return "low";
  if (v === "native" || v === "medium" || v === "high") return "native";
  return undefined;
}

export function nextTier(t: GfxTier): GfxTier {
  return GFX_TIERS[(GFX_TIERS.indexOf(t) + 1) % GFX_TIERS.length]!;
}

// ?gfx= wins, then the old ?isoq=high|low, then the saved choice, then the default.
export function pickTier(search: string, saved: string | null): { tier: GfxTier; pinned: boolean } {
  const q = new URLSearchParams(search);
  const url = asTier(q.get("gfx") ?? q.get("isoq"));
  if (url) return { tier: url, pinned: true };
  const s = asTier(saved);
  if (s) return { tier: s, pinned: true };
  return { tier: DEFAULT_TIER, pinned: false };
}

// ?dpr= forces the render scale (owner A/B); otherwise the device ratio, capped by the tier, never under 0.5.
export function renderPixelRatio(device: number, tier: GfxTier, override?: number): number {
  if (override !== undefined && Number.isFinite(override) && override > 0) return Math.min(3, Math.max(0.5, override));
  return Math.max(0.5, Math.min(device || 1, TIERS[tier].dprCap));
}

export function dprOverride(search: string): number | undefined {
  const raw = new URLSearchParams(search).get("dpr");
  if (raw === null || raw.trim() === "") return undefined;
  const v = Number(raw);
  return Number.isFinite(v) && v > 0 ? v : undefined;
}

// Outline width in device px: 2 CSS px at any zoom, whole pixels so the line never smears.
export function outlinePx(dpr: number): number {
  return Math.max(1, Math.round(2 * dpr));
}

// The bloom/AO post chain is only drawn on levels without a forge set (the set path has its own FXAA target), so it
// exists only there: on a set level it was about 105 MB of unused targets at native (perf critic loop 2, issue 3).
export function postAction(setBound: boolean, hasPost: boolean): "build" | "drop" | "keep" {
  if (setBound) return hasPost ? "drop" : "keep";
  return hasPost ? "keep" : "build";
}
