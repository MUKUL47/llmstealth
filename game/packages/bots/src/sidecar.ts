import type { BotOptions } from "./bot.js";

// The bot options a level's design sidecar carries (`bot` block, the clock, the clever routes), in one place so the
// soak tool and the band tests play the same bot. Facility times ("HH:MM[:SS]") become ticks through the sidecar clock.
export interface SidecarLike {
  clock?: { start?: string; ticksPerMinute?: number };
  fuseBoxes?: Array<{ standIn: string }>;
  routes?: Array<{ lures?: string[] }>;
  bot?: {
    lockSettleTicks?: number;
    avoid?: BotOptions["avoid"];
    levers?: Array<{ target: string; verb: string; after?: string; hide?: string }>;
    hideWindows?: Array<{ name: string; from?: string; until?: string }>;
  };
}

const secs = (t: string): number => {
  const [h = 0, m = 0, s = 0] = t.split(":").map(Number);
  return h * 3600 + m * 60 + s;
};

export function sidecarBotOptions(d: SidecarLike): Pick<BotOptions, "waitForLocks" | "lockSettleTicks" | "avoid" | "hideWindows"> & { levers: NonNullable<BotOptions["levers"]> } {
  const start = secs(d.clock?.start ?? "00:00");
  const tpm = d.clock?.ticksPerMinute ?? 1200;
  const tick = (t: string | undefined) => (t === undefined ? undefined : Math.trunc(((secs(t) - start) * tpm) / 60));
  const boxes = new Set((d.fuseBoxes ?? []).map((f) => f.standIn));
  const route = (d.routes ?? []).find((r) => Array.isArray(r.lures) && r.lures.length > 0);
  const raw: Array<{ target: string; verb: string; after?: string; hide?: string }> = d.bot?.levers ?? (route?.lures ?? []).map((t) => ({ target: t, verb: boxes.has(t) ? "cut" : "use" }));
  return {
    waitForLocks: d.clock !== undefined,
    ...(d.bot?.lockSettleTicks !== undefined ? { lockSettleTicks: d.bot.lockSettleTicks } : {}),
    ...(d.bot?.avoid ? { avoid: d.bot.avoid } : {}),
    ...(d.bot?.hideWindows ? { hideWindows: d.bot.hideWindows.map((h) => ({ name: h.name, ...(h.from ? { from: tick(h.from)! } : {}), ...(h.until ? { until: tick(h.until)! } : {}) })) } : {}),
    levers: raw.map((l) => ({ target: l.target, verb: l.verb, ...(l.after ? { after: tick(l.after)! } : {}), ...(l.hide ? { hide: l.hide } : {}) })),
  };
}
