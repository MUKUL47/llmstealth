import { UNITS_PER_TILE, floorDiv, type EntityId } from "@llmstealth/core";
import { Role, Routine, lookupOf } from "@llmstealth/gameplay-base";
import { Bot, EV, type BotCounters, type BotOptions, type BotSession } from "./bot.js";
import { unitsOf } from "./grid.js";
import type { BotStyle } from "./style.js";

export type Outcome = "win" | "caught" | "timeout" | "stuck";

export interface GuardStat {
  name: string;
  route: string;
  // Highest meter this guard reached on the player, of 1,000,000.
  maxMeter: number;
  sightTicks: number;
  spots: number;
  catches: number;
}

export interface RunResult {
  map: string;
  style: string;
  seed: number;
  outcome: Outcome;
  ticks: number;
  spots: number;
  // Closest call: the highest meter any guard reached on the player.
  maxMeter: number;
  catchTile?: [number, number];
  catchLight?: number;
  caughtBy?: string;
  spotTiles: Array<[number, number]>;
  guards: GuardStat[];
  bot: BotCounters & { status: string };
}

export interface RunOptions {
  map: string;
  style: BotStyle;
  seed: number;
  size: { w: number; h: number };
  objective?: string;
  maxTicks: number;
  waitForLocks?: boolean;
  lockSettleTicks?: number;
  avoid?: BotOptions["avoid"];
  levers?: BotOptions["levers"];
  hideWindows?: BotOptions["hideWindows"];
}

// Plays one session to the end. The bot only sees what a player could; the runner reads everything for the report.
export function runBot(s: BotSession, o: RunOptions): RunResult {
  const bot = new Bot(s, { style: o.style, seed: o.seed, size: o.size, objective: o.objective, waitForLocks: o.waitForLocks, lockSettleTicks: o.lockSettleTicks, avoid: o.avoid, levers: o.levers, hideWindows: o.hideWindows });
  const w = s.world;
  const look = lookupOf(w);
  const detType = w.componentType("detection");
  const guards = new Map<EntityId, GuardStat>();
  const stat = (e: EntityId): GuardStat => {
    let g = guards.get(e);
    if (!g) {
      g = { name: look?.nameOf(e) ?? `#${e}`, route: w.get(e, Routine)?.route ?? "", maxMeter: 0, sightTicks: 0, spots: 0, catches: 0 };
      guards.set(e, g);
    }
    return g;
  };
  // Every guard gets a row, so one that never notices the player shows up as useless instead of missing.
  for (const e of w.query(Role)) if (["guard", "captain"].includes(w.get(e, Role)!.kind)) stat(e);
  const t0 = w.tick;
  // With a mission, only its win counts: an exit reached without the objective is refused (objective_blocked) and
  // play goes on, as in the game.
  let withMission = s.events.some((e) => e.type === EV.missionStarted);
  let seen = s.events.length;
  let outcome: Outcome | undefined;
  let spots = 0;
  let maxMeter = 0;
  const spotTiles: Array<[number, number]> = [];
  let catchTile: [number, number] | undefined;
  let catchLight: number | undefined;
  let caughtBy: string | undefined;
  const tileOfPlayer = (): [number, number] => {
    const u = unitsOf(w, s.player)!;
    return [floorDiv(u.x, UNITS_PER_TILE), floorDiv(u.y, UNITS_PER_TILE)];
  };
  while (outcome === undefined) {
    bot.tick();
    if (detType) {
      for (const e of w.query(detType)) {
        const d = w.get(e, detType) as { meter: number; target?: EntityId; inSight: boolean };
        if (d.target !== undefined && d.target !== s.player) continue;
        if (d.meter === 0 && !d.inSight) continue;
        const g = stat(e);
        if (d.meter > g.maxMeter) g.maxMeter = d.meter;
        if (d.inSight) g.sightTicks++;
        if (d.meter > maxMeter) maxMeter = d.meter;
      }
    }
    for (; seen < s.events.length; seen++) {
      const e = s.events[seen]!;
      const p = e.payload as Record<string, unknown>;
      if (e.type === EV.spot && p.target === s.player) {
        spots++;
        stat(p.observer as EntityId).spots++;
        spotTiles.push(tileOfPlayer());
      } else if (e.type === EV.caught && p.target === s.player) {
        outcome = "caught";
        stat(p.npc as EntityId).catches++;
        caughtBy = stat(p.npc as EntityId).name;
        catchTile = tileOfPlayer();
        catchLight = bot.grid.lightAt(catchTile[0], catchTile[1]);
      } else if (e.type === EV.missionStarted) {
        withMission = true;
      } else if (e.type === EV.missionWon && outcome === undefined) {
        outcome = "win";
      } else if (e.type === EV.exitReached && p.actor === s.player && outcome === undefined && !withMission) {
        outcome = "win";
      }
    }
    if (outcome === undefined && w.tick - t0 >= o.maxTicks) outcome = "timeout";
    if (outcome === undefined && bot.gaveUp) outcome = "stuck";
  }
  return {
    map: o.map,
    style: o.style.id,
    seed: o.seed,
    outcome,
    ticks: w.tick - t0,
    spots,
    maxMeter,
    catchTile,
    catchLight,
    caughtBy,
    spotTiles,
    guards: [...guards.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)),
    bot: { ...bot.counters, status: bot.status },
  };
}
