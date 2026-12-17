// The facility clock's spoken side (story S4-1): cued exchanges a clock step or a radio check starts, played line by
// line in the overheard lane. And the papers that change during a run (Records Vault): Sable's count sheet ticks with
// the radio checks, the vault's sign-in sheet gets tonight's row. Pure: the host passes what happened.
import type { DocumentView, Exchange } from "./story.js";

export interface RollCall {
  // Facility time label of the call, "03:51:30".
  at: string;
  // Name on the sheet -> answered or missed.
  marks: Record<string, "ok" | "missed">;
}

const bare = (c: string) => c.replace(/[✓?—\s]+$/u, "").trim();

// The sheet's names come from the paper's first row (time, then one column per guard).
export function countSheet(d: DocumentView, o: { calls: RollCall[]; upcoming: string[] }): DocumentView {
  const names = (d.rows[0] ?? []).slice(1).map(bare).filter(Boolean);
  if (!names.length) return d;
  const cell = (n: string, m?: "ok" | "missed") => (m === "ok" ? `${n} ✓` : m === "missed" ? `${n} —?` : n);
  const rows = [...o.calls.map((c) => [c.at, ...names.map((n) => cell(n, c.marks[n]))]), ...o.upcoming.map((at) => [at, ...names])];
  const misses = o.calls.flatMap((c) => names.filter((n) => c.marks[n] === "missed").map((n) => `${n}: no answer, ${c.at}.`));
  const state = !o.calls.length ? "No count yet." : misses.length ? misses.join(" ") : "All even.";
  return { ...d, rows: rows.length ? rows : d.rows, mark: null, foot: d.foot ? `${state} ${d.foot}` : state };
}

// Tonight's row on the vault sheet: who opened the door and how; an override is not Sable's, so it is not signed.
export function vaultLog(d: DocumentView, opened: { at: string; by: "lock" | "override" } | null): DocumentView {
  if (!opened) return d;
  const row = opened.by === "lock" ? ["Tonight", opened.at, "opened by time lock", "S. Sable"] : ["Tonight", opened.at, "override", "?"];
  return { ...d, rows: [...d.rows, row] };
}

export type Entity = number;

export interface ClockTalkDeps {
  cued(cue: string): Exchange | null;
  // The map entity speaking for a character id, if he is on the floor.
  entityOf(characterId: string): Entity | undefined;
  // Alive and not chasing anyone.
  canSpeak(e: Entity): boolean;
  // Close enough to the player to be heard at all (through walls, muffled).
  heard(e: Entity): boolean;
  say(e: Entity, line: string): void;
}

// The 2.8 s rhythm of an overheard exchange.
const LINE_TICKS = 56;
// A queued exchange that could not start within this long is stale: its moment has passed.
const STALE_TICKS = 160;

type Kind = "clock" | "missed" | "roll";
const RANK: Record<Kind, number> = { roll: 0, clock: 1, missed: 2 };

interface Talk {
  kind: Kind;
  lines: { e: Entity; text: string }[];
  at: number;
  queued: number;
}

export class ClockTalk {
  private now: Talk | undefined;
  private next: Talk | undefined;
  private lastTick = -1;

  constructor(private readonly d: ClockTalkDeps) {}

  reset(): void {
    this.now = this.next = undefined;
    this.lastTick = -1;
  }

  // True while a cued exchange holds the floor; casual chatter waits.
  busy(): boolean {
    return this.now !== undefined;
  }

  clockStep(exchange: string, tick: number): void {
    this.start("clock", exchange, tick);
  }

  // A guard answered (or missed) his call; `name` is his character name ("Teague").
  radioCheck(name: string, missed: boolean, tick: number): void {
    this.start(missed ? "missed" : "roll", `${missed ? "missed" : "roll-call"}-${name.toLowerCase()}`, tick);
  }

  private start(kind: Kind, cue: string, tick: number): void {
    // One answer per roll call is enough to hear the count happen; the rest would bury the clock's own talk.
    if (kind === "roll" && (this.now || this.next)) return;
    const x = this.d.cued(cue);
    if (!x) return;
    const lines = x.lines.flatMap((l) => {
      const e = this.d.entityOf(l.characterId);
      return e !== undefined ? [{ e, text: `${l.speaker}: ${l.text}` }] : [];
    });
    if (!lines.some((l) => this.d.canSpeak(l.e) && this.d.heard(l.e))) return;
    const t: Talk = { kind, lines, at: tick, queued: tick };
    if (!this.now || RANK[kind] > RANK[this.now.kind]) {
      if (this.now && this.now.kind !== "roll") this.next = this.now;
      this.now = t;
    } else if (!this.next || RANK[kind] >= RANK[this.next.kind]) this.next = t;
  }

  tick(tick: number): void {
    // A rewind or restart runs the clock back: whatever was mid-sentence belongs to a timeline that is gone.
    if (tick < this.lastTick) this.reset();
    this.lastTick = tick;
    if (!this.now && this.next) {
      const n = this.next;
      this.next = undefined;
      if (tick - n.queued <= STALE_TICKS) this.now = { ...n, at: tick };
    }
    const t = this.now;
    // Ticks that ran without frames (a fast-forward, a skipped wait) carried the moment past: drop it, never replay late.
    if (t && tick - t.at > STALE_TICKS) {
      this.now = undefined;
      return;
    }
    if (!t || tick < t.at) return;
    let l = t.lines.shift();
    while (l && !this.d.canSpeak(l.e)) l = t.lines.shift();
    if (l) this.d.say(l.e, l.text);
    if (t.lines.length) t.at = tick + LINE_TICKS;
    else this.now = undefined;
  }
}

// Sable's sheet as the night went: one row per roll call, a mark per answer. A rewind replays the clock, so a roll
// call at or after a row's tick replaces the rows from there on instead of adding a second copy.
export class CountLog {
  private rows: (RollCall & { tick: number })[] = [];

  reset(): void {
    this.rows = [];
  }

  roll(at: string, tick: number): void {
    this.rows = this.rows.filter((r) => r.tick < tick);
    this.rows.push({ at, marks: {}, tick });
  }

  check(name: string, missed: boolean, tick: number): void {
    const row = [...this.rows].reverse().find((r) => r.tick <= tick);
    if (row) row.marks[name] = missed ? "missed" : "ok";
  }

  calls(tick: number): RollCall[] {
    return this.rows.filter((r) => r.tick <= tick).map((r) => ({ at: r.at, marks: { ...r.marks } }));
  }
}

// "03:51:30", or "03:52" on the minute.
export function clockLabel(seconds: number): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(seconds / 3600) % 24;
  const m = Math.floor(seconds / 60) % 60;
  const s = seconds % 60;
  return `${p(h)}:${p(m)}${s ? `:${p(s)}` : ""}`;
}
