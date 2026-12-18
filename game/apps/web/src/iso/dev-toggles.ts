// Owner comparison toggles for the iso view, read once from the URL. Dev only: the default is the shipped look.
//   ?cam=35           camera elevation in degrees instead of the default (owner bold move 1 kept it as a comparison)
// Per-pass switches, to measure each pass's cost on the owner's GPU (read with ?isostats on a build too):
//   ?look=0     no night grade: the set as the forge lit it; the blueprint, its early-out and the lamp gate stay
//   ?bp=0       unseen rooms drawn as rooms (no plan, no early-out)
//   ?mask=0     no baked lamp occlusion in the shaders
//   ?outline=0  no character hull or x-ray rim
//   ?shadows=0  no real-time shadow maps
//   ?moonc=1    opt in: the moon's static shadow cached, only movers redrawn (off: measured +0.4 ms GPU on the 780M, the
//               2048 depth blit costs more than the static redraw it saves)
//   ?merge=1    opt in: the set's static meshes merged at bind (off: -66 meshes, but no measured frame or submit win)
// The ?walls= cut is gone: the owner chose the 50 degree camera over a taller wall cut (DESIGN 2026-12-18).

export interface IsoDevToggles {
  elevDeg: number;
  look: boolean;
  blueprint: boolean;
  mask: boolean;
  outline: boolean;
  shadows: boolean;
  moonCache: boolean;
  merge: boolean;
}

export const DEFAULT_ELEV_DEG = 50;

function num(q: URLSearchParams, key: string, lo: number, hi: number): number | undefined {
  const raw = q.get(key);
  if (raw === null || raw.trim() === "") return undefined;
  const v = Number(raw);
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined;
}

export function devToggles(search: string): IsoDevToggles {
  const q = new URLSearchParams(search);
  const on = (k: string) => q.get(k) !== "0";
  return { elevDeg: num(q, "cam", 20, 75) ?? DEFAULT_ELEV_DEG, look: on("look"), blueprint: on("bp"), mask: on("mask"), outline: on("outline"), shadows: on("shadows"), moonCache: q.get("moonc") === "1", merge: q.get("merge") === "1" };
}

// Built games ignore the URL unless ?isostats is on: these are for the owner's comparisons, not for players.
const search = typeof location !== "undefined" ? location.search : "";
export const ISO_DEV: IsoDevToggles = devToggles((import.meta as { env?: { DEV?: boolean } }).env?.DEV || new URLSearchParams(search).has("isostats") ? search : "");
