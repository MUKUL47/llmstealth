import type { Rule, Scalar } from "./types.js";

export interface MatchContext {
  playerId?: number;
  assetOf?(entity: number): string | undefined;
  hidden?: boolean;
  // Whether the event's observer or npc was calm before it.
  calm?: boolean;
  // Whether no NPC is hunting any more.
  allCalm?: boolean;
  // Whether one of these sounds started within sec.
  recent?(sounds: string[], sec: number): boolean;
  // Whether the event's npc is the living guard nearest the player.
  nearestGuard?: boolean;
  // Clock roll calls heard so far this run.
  roll?: number;
}

type Payload = Record<string, unknown>;

// The actor of an event, for `who`: the field that names who did it differs per event family.
const ACTOR_FIELDS = ["actor", "npc", "observer"] as const;

function actorOf(p: Payload): number | undefined {
  for (const f of ACTOR_FIELDS) if (typeof p[f] === "number") return p[f] as number;
  return undefined;
}

// `<field>Asset` keys compare the asset id of the entity in payload[<field>], so rules can say "a read on a terminal".
function fieldValue(p: Payload, key: string, ctx: MatchContext): unknown {
  if (key in p) return p[key];
  if (key.endsWith("Asset")) {
    const ent = p[key.slice(0, -"Asset".length)];
    return typeof ent === "number" ? ctx.assetOf?.(ent) : undefined;
  }
  return undefined;
}

export function matches(when: Record<string, Scalar | Scalar[]> | undefined, p: Payload, ctx: MatchContext): boolean {
  if (!when) return true;
  for (const [k, want] of Object.entries(when)) {
    const v = fieldValue(p, k, ctx);
    if (Array.isArray(want) ? !want.includes(v as Scalar) : v !== want) return false;
  }
  return true;
}

// First matching rule wins, so a table lists specific cases before the fallback.
export function pickRule(rules: Rule[] | undefined, payload: unknown, ctx: MatchContext): Rule | undefined {
  if (!rules) return undefined;
  const p = (payload ?? {}) as Payload;
  for (const r of rules) {
    if (!matches(r.when, p, ctx)) continue;
    if (r.ifHidden !== undefined && ctx.hidden !== undefined && r.ifHidden !== ctx.hidden) continue;
    if (r.ifCalm !== undefined && r.ifCalm !== (ctx.calm ?? true)) continue;
    if (r.ifAllCalm !== undefined && r.ifAllCalm !== (ctx.allCalm ?? true)) continue;
    if (r.ifRecent && !ctx.recent?.(r.ifRecent.sounds, r.ifRecent.sec)) continue;
    // A listener that cannot place the guards treats every npc as the nearest, so nothing is thinned out.
    if (r.ifNearestGuard !== undefined && r.ifNearestGuard !== (ctx.nearestGuard ?? true)) continue;
    if (r.minRoll !== undefined && (ctx.roll ?? 0) < r.minRoll) continue;
    // Without a known player id the `who` filter is skipped, so a listener that cannot tell still hears everything.
    if (r.who && ctx.playerId !== undefined) {
      const isPlayer = actorOf(p) === ctx.playerId;
      if ((r.who === "player") !== isPlayer) continue;
    }
    return r;
  }
  return undefined;
}

// A loop key names a payload field ("device" -> "device:12") or, when the payload has no such field, is literal.
export function resolveKey(key: string, payload: unknown): string {
  const v = (payload as Payload | undefined)?.[key];
  return v === undefined ? key : `${key}:${String(v)}`;
}
