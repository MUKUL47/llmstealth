/*
 * The director's first story job: one line from Lantern on the debrief receipt, made from the facts of the run.
 * Presentation only: it never touches the sim. Every line, from any backend, passes checkRemark; a missing, failed or
 * rejected line falls back to the level's authored remark. The shown line is cached per level, seed and facts, so a
 * replay of the same run reads the same line.
 */

export interface RunFacts {
  levelId: string;
  seed: number;
  style: "ghost" | "nonLethal" | "lethal";
  // Names of the people who saw Tally, first spotter first.
  spottedBy: string[];
  kills: number;
  // A civilian who raised the alarm, by name.
  witness: string | null;
  // null when rewinds are off.
  rewinds: number | null;
  timeS: number;
  optionalDone: number;
  optionalTotal: number;
  // Names of the people on this floor; a line may only name these (and Tally).
  cast: string[];
}

export interface RemarkRules {
  maxChars: number;
  // Every named person in the world; naming one who is not in facts.cast is a made-up witness.
  knownNames: string[];
  // Words or names that must never appear (other games' names, slurs, ...).
  blocked: string[];
}

export type RemarkBackend =
  | { name: string; sync: true; remark(f: RunFacts): string | undefined }
  | { name: string; sync: false; remark(f: RunFacts): Promise<string> };

export interface RemarkCache {
  get(key: string): string | undefined;
  set(key: string, text: string): void;
}

export interface RemarkResult {
  text: string | null;
  source: "cache" | "backend" | "fallback";
  // Why the backend line was not used, when it was not.
  why: string;
}

const PRAISE = /\b(good|nice|well done|great|clean|perfect|proud|excellent)\b/i;
// Lantern leaves things out; a stated reason is the one thing the handler never gives.
const REASON = /\b(because|in order to|the reason|so that)\b/i;

const words = (s: string) => new RegExp(`\\b${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");

// "" when the line may be shown, else why not.
export function checkRemark(text: unknown, f: RunFacts, rules: RemarkRules): string {
  if (typeof text !== "string" || !text.trim()) return "empty";
  if (/[\r\n]/.test(text)) return "more than one line";
  if (text.length > rules.maxChars) return `${text.length} chars, max ${rules.maxChars}`;
  if (/[{}<>]/.test(text)) return "markup or a placeholder left in";
  if (f.kills > 0 && PRAISE.test(text)) return "praises a run with a kill";
  if (REASON.test(text)) return "states a reason";
  for (const b of rules.blocked) if (b && words(b).test(text)) return `blocked word "${b}"`;
  const here = new Set([...f.cast, "Tally"].map((n) => n.toLowerCase()));
  for (const n of rules.knownNames) if (!here.has(n.toLowerCase()) && words(n).test(text)) return `names ${n}, who is not on this floor`;
  return "";
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// Plain code: the most telling fact of the run, said dry. undefined when nothing stands out (the authored line fits).
export function rulesRemark(f: RunFacts): string | undefined {
  if (f.kills > 0) return f.kills === 1 ? "One on the floor. The file has a line for it." : `${f.kills} on the floor. The file has a page.`;
  if (f.witness) return `${f.witness} told someone. Not much, but someone.`;
  const who = f.spottedBy[0];
  if (who) return f.spottedBy.length > 1 ? `${who} and ${f.spottedBy.length - 1} more saw you. They'll compare.` : `${who} saw you. ${who} will mention it.`;
  if ((f.rewinds ?? 0) > 0) return f.rewinds === 1 ? "You went back once. I counted." : `You went back ${f.rewinds} times. I counted.`;
  if (f.optionalTotal > 0 && f.optionalDone < f.optionalTotal) return "You left a page unread. It keeps.";
  if (f.style === "ghost") return `In and out in ${mmss(f.timeS)}. Nobody looked up.`;
  return undefined;
}

export const rulesRemarkBackend: RemarkBackend = { name: "rules", sync: true, remark: rulesRemark };

export type RemarkForce = "silent" | "throw" | "long" | "praise" | "reason" | "stranger";

// Fixed lines and forced failures, so tests can drive every path without a model.
export function createMockRemarkBackend(force?: RemarkForce, line = "Noted. The file is thinner than most."): RemarkBackend {
  return {
    name: "mock",
    sync: true,
    remark(f) {
      if (force === "silent") return undefined;
      if (force === "throw") throw new Error("mock: forced error");
      if (force === "long") return "x".repeat(200);
      if (force === "praise") return "Good work on the floor tonight.";
      if (force === "reason") return "They hired you because you count.";
      if (force === "stranger") return "Odile Fenn sends her regards.";
      return line.replace("{level}", f.levelId);
    },
  };
}

// FNV-1a over the facts that shape the line, so the same run on the same seed maps to the same key.
export function remarkKey(f: RunFacts): string {
  const body = JSON.stringify([f.style, f.spottedBy, f.kills, f.witness, f.rewinds, Math.floor(f.timeS), f.optionalDone, f.optionalTotal]);
  let h = 0x811c9dc5;
  for (let i = 0; i < body.length; i++) h = Math.imul(h ^ body.charCodeAt(i), 0x01000193) >>> 0;
  return `remark:${f.levelId}:${f.seed}:${h.toString(16)}`;
}

export function memoryRemarkCache(): RemarkCache {
  const m = new Map<string, string>();
  return { get: (k) => m.get(k), set: (k, v) => void m.set(k, v) };
}

function settle(o: { facts: RunFacts; fallback: string | null; cache?: RemarkCache; rules: RemarkRules }, line: unknown, why0: string): RemarkResult {
  const why = why0 || (line === undefined ? "no answer" : checkRemark(line, o.facts, o.rules));
  const r: RemarkResult = why ? { text: o.fallback, source: "fallback", why } : { text: line as string, source: "backend", why: "" };
  if (r.text !== null) o.cache?.set(remarkKey(o.facts), r.text);
  return r;
}

// Sync backends only (rules, mock); an async backend answers through debriefRemarkAsync.
export function debriefRemark(o: { facts: RunFacts; fallback: string | null; backend?: RemarkBackend; cache?: RemarkCache; rules: RemarkRules }): RemarkResult {
  const hit = o.cache?.get(remarkKey(o.facts));
  if (hit !== undefined) return { text: hit, source: "cache", why: "" };
  if (!o.backend) return settle(o, undefined, "no backend");
  if (!o.backend.sync) return { text: o.fallback, source: "fallback", why: "async backend: use debriefRemarkAsync" };
  try {
    return settle(o, o.backend.remark(o.facts), "");
  } catch (e) {
    return settle(o, undefined, `error: ${(e as Error).message}`);
  }
}

export async function debriefRemarkAsync(o: { facts: RunFacts; fallback: string | null; backend: RemarkBackend; cache?: RemarkCache; rules: RemarkRules }): Promise<RemarkResult> {
  const hit = o.cache?.get(remarkKey(o.facts));
  if (hit !== undefined) return { text: hit, source: "cache", why: "" };
  try {
    return settle(o, await o.backend.remark(o.facts), "");
  } catch (e) {
    return settle(o, undefined, `error: ${(e as Error).message}`);
  }
}
