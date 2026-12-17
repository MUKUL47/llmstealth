import type { Answer, DecisionRequest, OptionKind } from "./types.js";

// Sync backends answer inside the tick that asked and must be pure functions of the request (rules, mock, tiny).
// Async backends (remote) answer whenever they answer; the host turns that into a command (see bridge.ts).
// A sync backend returning undefined means "no answer", which the sim treats like a timeout.
export type DirectorBackend =
  | { name: string; sync: true; decide(req: DecisionRequest): Answer | undefined }
  | { name: string; sync: false; decide(req: DecisionRequest): Promise<Answer> };

export const RADIO: Readonly<Record<OptionKind, string>> = {
  restore: "Get that power back on first.",
  post_exit: "Take the exit. Nobody leaves.",
  post_objective: "Stand on the objective. Do not move.",
  pair_sweep: "Pair up and sweep it, shoulder to shoulder.",
  search: "Check the next room over. Quietly.",
  check_containers: "Open every locker in there. Every one.",
  hold: "Everyone hold position. Eyes open, radios on.",
};

// The shortlist is already in priority order, so the rule is: the best non-hold option, else hold.
export function rulesPick(req: Pick<DecisionRequest, "options">): Answer {
  const o = req.options.find((x) => x.kind !== "hold") ?? req.options[0]!;
  return { pick: o.id, radio: RADIO[o.kind], reason: `rules: ${o.kind}` };
}

export const rulesBackend: DirectorBackend = { name: "rules", sync: true, decide: rulesPick };

export type MockForce = OptionKind | "invalid" | "silent" | "throw";

// Same rule as director/lib.mjs mockPick, plus forced outcomes so tests can drive every failure path.
export function createMockBackend(force?: MockForce): DirectorBackend {
  return {
    name: "mock",
    sync: true,
    decide(req) {
      if (force === "silent") return undefined;
      if (force === "throw") throw new Error("mock: forced error");
      if (force === "invalid") return { pick: "o9", radio: "Testing a bad order.", reason: "mock: forced invalid pick" };
      const o = (force && req.options.find((x) => x.kind === force)) || req.options.find((x) => x.kind !== "hold") || req.options[0]!;
      return { pick: o.id, radio: RADIO[o.kind], reason: `mock: ${force && o.kind === force ? `forced ${o.kind}` : "first non-hold option"}` };
    },
  };
}

// The distilled model's input (distill/features.js). Kinds are mapped to the names it was trained on.
const TINY_KIND: Readonly<Record<OptionKind, string>> = {
  restore: "restore",
  post_exit: "post_exit",
  post_objective: "post_doc",
  pair_sweep: "sweep",
  search: "search",
  check_containers: "cabinets",
  hold: "hold",
};
const TINY_TRIGGER: Readonly<Record<string, string>> = { door_left_open: "door_open" };

export interface TinySituation {
  trigger: string;
  room: string;
  nLive: number;
  nAlert: number;
  nBusy: number;
  nWary: number;
  nOrdered: number;
  sees: boolean;
  options: Array<{ id: string; kind: string; pos: number; guards: string[]; room: string | null }>;
  guards: Array<{ id: string; state: string; room: string | null; order: string | null; seeing: boolean }>;
}

export interface TinyModel {
  // Scores the shortlist and returns the chosen option id.
  pick(s: TinySituation): { id: string; p: number };
}

export function tinySituation(req: DecisionRequest, ordered: ReadonlySet<number> = new Set()): TinySituation {
  const live = req.guards.filter((g) => !g.down);
  const n = (f: (g: (typeof live)[number]) => boolean) => live.filter(f).length;
  const nameOf = (id: number) => req.guards.find((g) => g.id === id)?.name ?? `#${id}`;
  return {
    trigger: TINY_TRIGGER[req.hit.kind] ?? req.hit.kind,
    room: req.hit.room,
    nLive: live.length,
    nAlert: n((g) => g.state === "alert"),
    nBusy: n((g) => g.state === "busy"),
    nWary: n((g) => g.state === "wary"),
    nOrdered: n((g) => ordered.has(g.id)),
    sees: live.some((g) => g.seeing),
    options: req.options.map((o, pos) => {
      const t = o.assignments[0]?.task;
      return { id: o.id, kind: TINY_KIND[o.kind], pos, guards: o.assignments.map((a) => nameOf(a.guard)), room: t && "room" in t ? t.room : null };
    }),
    guards: req.guards.map((g) => ({ id: g.name, state: g.down ? "down" : g.state, room: g.down ? null : g.room, order: ordered.has(g.id) ? "order" : null, seeing: g.seeing })),
  };
}

// Slot for the distilled net. Its float math may differ across JS engines, which is fine: like every backend its
// answer is recorded, and replays read the record.
export function createTinyBackend(model: TinyModel): DirectorBackend {
  return {
    name: "tiny",
    sync: true,
    decide(req) {
      const r = model.pick(tinySituation(req));
      const o = req.options.find((x) => x.id === r.id);
      return { pick: r.id, radio: o ? RADIO[o.kind] : RADIO.hold, reason: `tiny: ${o?.kind ?? "?"} (p=${r.p})` };
    },
  };
}

export interface FetchLike {
  (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: unknown }): Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
}

export interface RemoteOptions {
  // The existing director/server.mjs, localhost only.
  url?: string;
  timeoutMs?: number;
  fetch?: FetchLike;
}

// The request in the shape director/server.mjs checks (checkSnapshot) and renders (renderSnapshot).
export function serverSnapshot(req: DecisionRequest): Record<string, unknown> {
  const live = req.guards.filter((g) => !g.down);
  const nAlert = live.filter((g) => g.state === "alert").length;
  const sees = live.some((g) => g.seeing);
  const s: Record<string, unknown> = {
    trigger: TINY_TRIGGER[req.hit.kind] ?? req.hit.kind,
    cause: req.hit.cause,
    event: req.hit.text,
    t: Math.floor(req.tick / 20),
    permanent_left: 0,
    history: req.history,
    npcs: live.map((g) => ({ id: g.name, room: g.room, state: g.state, traits: g.trait, order: "none" })),
    alert: `${nAlert} of ${live.length} guards alert; ${sees ? "a guard can see the intruder right now" : "no guard can see the intruder"}`,
    options: req.options.map((o) => ({ id: o.id, kind: o.kind, text: o.text })),
  };
  if (req.retryReason) s.retry_reason = req.retryReason;
  return s;
}

// Code only for now: never run against a paid API from tests. Uses AbortController and setTimeout, which are host
// (not sim) facilities; the sim only ever sees the command the bridge makes from the result.
export function createRemoteBackend(opts: RemoteOptions = {}): DirectorBackend {
  const url = (opts.url ?? "http://127.0.0.1:8787").replace(/\/$/, "") + "/director";
  const limit = opts.timeoutMs ?? 15000;
  return {
    name: "remote",
    sync: false,
    async decide(req) {
      const g = globalThis as unknown as { fetch?: FetchLike; AbortController?: new () => { signal: unknown; abort(): void }; setTimeout: (f: () => void, ms: number) => unknown; clearTimeout: (h: unknown) => void };
      const f = opts.fetch ?? g.fetch;
      if (!f) throw new Error("no fetch available");
      const ac = g.AbortController ? new g.AbortController() : undefined;
      const tm = g.setTimeout(() => ac?.abort(), limit);
      try {
        const r = await f(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(serverSnapshot(req)), signal: ac?.signal });
        const j = (await r.json().catch(() => ({}))) as Partial<Answer> & { error?: string; message?: string };
        if (!r.ok) throw new Error(j.error ? `${j.error}: ${j.message ?? ""}` : `HTTP ${r.status}`);
        if (typeof j.pick !== "string") throw new Error("answer has no pick");
        return { pick: j.pick, radio: typeof j.radio === "string" ? j.radio : "", reason: typeof j.reason === "string" ? j.reason : "" };
      } catch (e) {
        const err = e as { name?: string; message?: string };
        throw new Error(err.name === "AbortError" ? `timeout after ${limit} ms` : (err.message ?? String(e)));
      } finally {
        g.clearTimeout(tm);
      }
    },
  };
}
