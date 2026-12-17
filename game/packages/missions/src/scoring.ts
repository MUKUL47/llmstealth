import type { StarDef } from "./definition.js";

export type Difficulty = "easy" | "normal" | "hard";

export interface RunStats {
  completed: number;
  ticks: number;
  spots: number;
  witnessed: number;
  alarms: number;
  kills: number;
  civiliansHarmed: number;
  civiliansKilled: number;
  bodiesFound: number;
  optionalDone: number;
  optionalTotal: number;
  noticed: number;
  // Take-downs landed in a guard's reaction beat; scoring.json's ghost conditions need it at 0.
  reflexTakedowns: number;
  rollCallsMissed: number;
  // 0/1 flags from MissionRun.facts().
  openedEarly: number;
  missedVan: number;
  // The tick each done objective completed on, e.g. "objectiveTick.take-ledger".
  [objectiveTick: `objectiveTick.${string}`]: number;
}

export type StatId = keyof RunStats;

export interface Cond {
  stat: string;
  op: "==" | "!=" | "<=" | ">=" | "<" | ">";
  value?: number;
  param?: string;
  paramTimesTickRate?: boolean;
  otherStat?: string;
}

export type ScoringRule =
  | { id: string; kind: "flat"; when: Cond[]; points: number }
  | { id: string; kind: "perUnit"; stat: string; points: number; capUnits?: number }
  // `when`: the time row pays only on runs that meet it (critic round 3 L3-10: unspotted runs only).
  | { id: string; kind: "timeLinear"; max: number; zeroAtParMultiple: number; when?: Cond[] };

// The shape of content/design/scoring.json; the host passes the parsed file.
export interface ScoringConfig {
  tickRate: number;
  stats: Record<string, string>;
  rules: ScoringRule[];
  totals: { floorAtZero: boolean; difficultyPermille: Record<Difficulty, number> };
  par?: { showAfterFirstClear?: boolean };
  stars: { finish: { when: Cond[] }; kinds: Record<string, { when: Cond[] }> };
}

export interface ScoreRow {
  id: string;
  points: number;
}

export interface Score {
  // Every rule in config order, zero rows included, so the results screen can show what was missed.
  rows: ScoreRow[];
  subtotal: number;
  difficultyPermille: number;
  total: number;
}

export interface StarResult {
  id: string;
  kind: string;
  met: boolean;
  // Its conditions held, but a run-wide rule took it away ("bodyFound").
  capped?: string;
}

const OPS: Record<Cond["op"], (a: number, b: number) => boolean> = {
  "==": (a, b) => a === b,
  "!=": (a, b) => a !== b,
  "<=": (a, b) => a <= b,
  ">=": (a, b) => a >= b,
  "<": (a, b) => a < b,
  ">": (a, b) => a > b,
};

const stat = (s: RunStats, id: string): number => (s as unknown as Record<string, number>)[id] ?? 0;

export function testConds(cfg: ScoringConfig, conds: readonly Cond[], s: RunStats, params: Record<string, number> = {}): boolean {
  return conds.every((c) => {
    let right = c.otherStat !== undefined ? stat(s, c.otherStat) : c.param !== undefined ? (params[c.param] ?? 0) : (c.value ?? 0);
    if (c.paramTimesTickRate) right *= cfg.tickRate;
    return OPS[c.op](stat(s, c.stat), right);
  });
}

// Same arithmetic as content/design/validate-scoring.mjs score(); integers only, so it is deterministic.
export function scoreRun(cfg: ScoringConfig, s: RunStats, difficulty: Difficulty, parTimeSeconds: number | null): Score {
  const rows: ScoreRow[] = [];
  for (const r of cfg.rules) {
    let pts = 0;
    if (r.kind === "flat") pts = testConds(cfg, r.when, s) ? r.points : 0;
    else if (r.kind === "perUnit") pts = Math.min(stat(s, r.stat), r.capUnits ?? Number.MAX_SAFE_INTEGER) * r.points;
    else if (r.kind === "timeLinear" && s.completed && parTimeSeconds !== null && parTimeSeconds > 0 && testConds(cfg, r.when ?? [], s)) {
      const par = parTimeSeconds * cfg.tickRate;
      const z = r.zeroAtParMultiple;
      pts = Math.max(0, Math.min(r.max, Math.floor((r.max * (z * par - s.ticks)) / (par * (z - 1)))));
    }
    rows.push({ id: r.id, points: pts });
  }
  const sum = rows.reduce((a, r) => a + r.points, 0);
  const subtotal = cfg.totals.floorAtZero ? Math.max(0, sum) : sum;
  const permille = cfg.totals.difficultyPermille[difficulty];
  return { rows, subtotal, difficultyPermille: permille, total: Math.floor((subtotal * permille) / 1000) };
}

export function evaluateStars(cfg: ScoringConfig, stars: readonly StarDef[], s: RunStats): StarResult[] {
  const out: StarResult[] = [{ id: "finish", kind: "finish", met: testConds(cfg, cfg.stars.finish.when, s) }];
  for (const st of stars) {
    const kind = cfg.stars.kinds[st.kind];
    out.push({ id: st.id, kind: st.kind, met: kind !== undefined && testConds(cfg, kind.when, s, st.params) });
  }
  // Critic round 4 G4-4: a found body is never a perfect run, whatever the level's star kinds ask; the last star goes.
  if (s.bodiesFound > 0 && out.length >= 3 && out.every((x) => x.met)) {
    const last = out[out.length - 1]!;
    last.met = false;
    last.capped = "bodyFound";
  }
  return out;
}

// Par is shown only once the level has been cleared, so a first run is about learning the level (critic round 3 LI-14).
export function parShown(cfg: Pick<ScoringConfig, "par">, clearedBefore: boolean): boolean {
  return !cfg.par?.showAfterFirstClear || clearedBefore;
}

// A level's own badge (story file `badges`): every `when` holds and every `used` entry was used by the player, as a
// map name ("breaker-ups") or name and verb ("breaker-ups:cut"). Only a won run earns badges.
export interface BadgeDef {
  id: string;
  when?: Cond[];
  used?: string[];
}

export function evaluateBadges(cfg: ScoringConfig, defs: readonly BadgeDef[], s: RunStats, used: readonly string[]): string[] {
  if (!s.completed) return [];
  const u = new Set(used);
  return defs.filter((b) => testConds(cfg, b.when ?? [], s) && (b.used ?? []).every((x) => u.has(x))).map((b) => b.id);
}
