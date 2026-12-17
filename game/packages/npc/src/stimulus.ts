import { STIMULUS_EVENT, tileToUnits, type EntityId, type GameEvent, type StimulusEvent, type World } from "@llmstealth/core";
import { Role, Transform } from "@llmstealth/gameplay-base";
import { Brain, investigate, type Ctx } from "./brain.js";
import { sq, standTile, tileCentre, tileOfUnits, unitsOf } from "./common.js";

export const STIMULUS_LISTENS = [STIMULUS_EVENT] as const;

// The fields of a distractions.json engine.stimuli row the guards act on; the rest (barks, sight cues) is unused yet.
export interface NpcStimulusDef {
  soundRadius: number;
  responders: { investigators: number };
  // glance | investigate | search: how far a responder goes. investigate means it puts things back and returns.
  maxResponse: string;
  attracts: readonly string[];
  // ticks: how long the reset takes once the responder stands at the source.
  reset: { action: string; ticks?: number };
}

// Routes each stimulus to the nearest guards it attracts within its sound radius, up to its investigator count. A
// responder walks over, uses the reset verb on the source (pockets the coin, fixes the printer) and then returns or
// searches, capped by maxResponse. Pulses of a device already being answered add nobody.
export function routeStimuli(c: Ctx, guards: readonly EntityId[], box: readonly GameEvent[]): void {
  const table = c.env.stimuli;
  if (!table) return;
  const { world } = c;
  for (const ev of box) {
    const s = ev.payload as StimulusEvent;
    const def = table[s.kind];
    if (!def || def.maxResponse === "glance") continue;
    const answering = s.source === 0 ? 0 : guards.filter((g) => {
      const b = world.get(g, Brain)!;
      return b.state === "investigate" && b.task === "reset" && b.taskTarget === s.source;
    }).length;
    let want = def.responders.investigators - answering;
    if (want <= 0) continue;
    // A box with a named fixer is his job wherever he is on the floor; the rest of the crew hold their posts.
    const fixer = fixerOf(world, s.source);
    const near = guards
      .filter((g) => !fixer || g === fixer)
      .map((g) => {
        const t = world.get(g, Transform)!;
        const u = unitsOf(t);
        return { g, t, d: sq(u.x - s.x) + sq(u.y - s.y) };
      })
      .filter(({ g, t, d }) => t.floor === s.floor && (fixer !== 0 || d <= sq(def.soundRadius)) && def.attracts.includes(world.get(g, Role)!.kind))
      .sort((a, b) => a.d - b.d || a.g - b.g);
    for (const { g, t } of near) {
      if (want <= 0) break;
      const b = world.get(g, Brain)!;
      if (b.task === "reset" || b.order) continue;
      const resetVerb = def.reset.action !== "none" && s.source !== 0 && world.isAlive(s.source) ? (s.resetAction ?? def.reset.action) : "";
      const here = tileOfUnits(tileToUnits(t.x), tileToUnits(t.y));
      // A reset is done at its source (the fuse box, the printer), not at the stimulus point, which for a power cut
      // is the middle of the room that went dark.
      // A breaker with checkFirst sends the fixer to the panel the crew believes in before the real one.
      const via = resetVerb ? checkFirstOf(world, s.source) : 0;
      const src = via ? world.get(via, Transform) : resetVerb ? world.get(s.source, Transform) : undefined;
      const at = src ? tileOfUnits(tileToUnits(src.x), tileToUnits(src.y)) : tileOfUnits(s.x, s.y);
      const stand = standTile(c.pf, src?.floor ?? s.floor, at, here);
      if (!stand) continue;
      const task = resetVerb ? { kind: "reset" as const, target: s.source } : undefined;
      if (!investigate(c, g, b, tileCentre(stand.x), tileCentre(stand.y), ev, task)) continue;
      b.via = via;
      b.taskVerb = resetVerb;
      b.taskTicks = resetVerb ? Math.max(0, def.reset.ticks ?? 0) : 0;
      b.taskNext = def.maxResponse === "investigate" ? "return" : "search";
      want--;
    }
  }
}

// world-rules' fuse.checkFirst, read by component id; 0 when absent or gone.
function checkFirstOf(world: World, box: EntityId): EntityId {
  const t = world.componentType("fuse");
  const v = t && world.has(box, t) ? (world.get(box, t) as { checkFirst?: unknown }).checkFirst : undefined;
  return typeof v === "number" && v !== 0 && world.isAlive(v) && world.get(v, Transform) ? v : 0;
}

function fixerOf(world: World, box: EntityId): EntityId {
  const t = world.componentType("fuse");
  const v = t && box !== 0 && world.isAlive(box) && world.has(box, t) ? (world.get(box, t) as { fixer?: unknown }).fixer : undefined;
  return typeof v === "number" && v !== 0 && world.isAlive(v) ? v : 0;
}
