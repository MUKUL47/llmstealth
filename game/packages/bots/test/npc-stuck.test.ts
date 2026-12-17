import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { tileToUnits, type EntityId, type World } from "@llmstealth/core";
import { Mover, Role, Transform } from "@llmstealth/gameplay-base";
import { loadDetection, loadProfile } from "../../headless/src/profile.ts";
import { startPlay } from "../../headless/src/play.ts";
import { MAP_PRESETS, STYLES, Bot } from "../src/index.ts";

const detection = loadDetection();
if (!detection.ok) throw new Error(detection.errors.join("\n"));
const profile = loadProfile("play");
if (!profile.ok) throw new Error(profile.errors.join("\n"));

// An NPC is stuck when it keeps asking to walk (mover.moving) for more than 3 s of ticks without getting a quarter
// tile from where it last made progress. Waiting (holding, door waits, yielding) does not count, pushing does, even
// in short bursts, so a deadlock the guard brain breaks and re-enters every few ticks is still caught.
const STUCK_TICKS = 60;
const PROGRESS = 64;

class StuckWatch {
  private anchor = new Map<EntityId, { x: number; y: number; pushing: number }>();
  readonly stuck = new Map<EntityId, number>();

  constructor(private world: World) {}

  sample(): void {
    const w = this.world;
    for (const e of w.query(Role, Mover, Transform)) {
      if (w.get(e, Role)!.kind === "player") continue;
      const t = w.get(e, Transform)!;
      const x = tileToUnits(t.x);
      const y = tileToUnits(t.y);
      const a = this.anchor.get(e);
      if (!a || (x - a.x) ** 2 + (y - a.y) ** 2 > PROGRESS * PROGRESS) {
        this.anchor.set(e, { x, y, pushing: 0 });
        continue;
      }
      if (w.get(e, Mover)!.moving && ++a.pushing === STUCK_TICKS) this.stuck.set(e, (this.stuck.get(e) ?? 0) + 1);
      if (a.pushing > STUCK_TICKS * 4) a.pushing = 0;
    }
  }
}

const MAPS = ["harbour-4", "harbour-full"] as const;
const raw = (m: string) => JSON.parse(readFileSync(new URL(`../../../maps/${MAP_PRESETS[m]!.file}`, import.meta.url), "utf8"));

function soak(map: string, seed: number, bot?: keyof typeof STYLES): number {
  const rawMap = raw(map);
  const r = startPlay(profile.ok ? profile.plugins : [], rawMap, { seed, detection: detection.ok ? detection.config : undefined, difficulty: "normal" });
  if (!r.ok) throw new Error(r.errors.join("\n"));
  const s = r.session;
  const watch = new StuckWatch(s.world);
  const b = bot ? new Bot(s, { style: STYLES[bot]!, seed, size: rawMap.size, objective: MAP_PRESETS[map]!.objective }) : undefined;
  // Ten simulated minutes at 20 Hz; a bot run ends early when it is caught or wins.
  for (let i = 0; i < 12000; i++) {
    if (b) {
      if (b.gaveUp || s.events.some((e) => e.type === "caught" || e.type === "exit_reached")) break;
      b.tick();
    } else s.sched.step();
    watch.sample();
  }
  return [...watch.stuck.values()].reduce((a, n) => a + n, 0);
}

describe("NPCs never deadlock", () => {
  for (const map of MAPS) {
    it(`${map}: 10 minutes with the player idle, 3 seeds, no NPC pushes without progress for 3 s`, () => {
      const counts = [1, 2, 3].map((seed) => soak(map, seed));
      expect(counts).toEqual([0, 0, 0]);
    });
    it(`${map}: bot runs, 2 seeds x 2 styles, no NPC pushes without progress for 3 s`, () => {
      const counts = [1, 2].flatMap((seed) => (["ghost", "normal"] as const).map((st) => soak(map, seed, st)));
      expect(counts).toEqual([0, 0, 0, 0]);
    });
  }
}, 600_000);
