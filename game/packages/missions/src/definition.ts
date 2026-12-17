export const OBJECTIVE_TYPES = ["steal", "reach", "escape", "interact"] as const;
export type ObjectiveType = (typeof OBJECTIVE_TYPES)[number];

export interface ObjectiveDef {
  id: string;
  type: ObjectiveType;
  text?: string;
  optional: boolean;
  requires: string[];
  // steal: item; reach: zone; escape: target (exit entity name) and/or zone; interact: target, zone.
  // count (steal): how many matching pickups complete it; default 1.
  // targets (escape): any of these exits completes it; the first is the planned one, so leaving by another is a fallback
  // the debrief can name (c1-l3: the van, or the yard gate once it has gone).
  params: { item?: string; zone?: string; target?: string; targets?: string[]; count?: number };
}

export interface StarDef {
  // Stable id used in results; the story shape numbers stars instead, so "s<star>" is derived from it.
  id: string;
  kind: string;
  params: Record<string, number>;
  text?: string;
}

export interface PayDef {
  fee: number;
  bonuses: Array<{ kind: string; amount: number }>;
}

export interface MissionDef {
  id: string;
  objectives: ObjectiveDef[];
  // Level stars without the implicit finish star.
  stars: StarDef[];
  pay: PayDef | null;
  receipt: Record<string, string>;
}

export type ParseResult = { ok: true; mission: MissionDef } | { ok: false; errors: string[] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9][a-z0-9.-]*$/.test(v);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

const NEEDS: Record<ObjectiveType, Array<"item" | "zone" | "target">> = {
  steal: ["item"],
  reach: ["zone"],
  escape: [],
  interact: ["target"],
};

// `starKinds` are the extra star kinds the scoring config knows (scoring.json stars.kinds); "finish" is always implicit.
export function parseMission(raw: unknown, starKinds: readonly string[]): ParseResult {
  const errors: string[] = [];
  const err = (p: string, m: string) => errors.push(`${p}: ${m}`);
  if (!isObj(raw)) return { ok: false, errors: ["mission: must be an object"] };
  if (!isId(raw.id)) err("id", "must be a lowercase id");

  const objectives: ObjectiveDef[] = [];
  if (!Array.isArray(raw.objectives) || raw.objectives.length === 0) err("objectives", "must be a non-empty array");
  else
    raw.objectives.forEach((o: unknown, i) => {
      const p = `objectives[${i}]`;
      if (!isObj(o)) return err(p, "must be an object");
      if (!isId(o.id)) err(`${p}.id`, "must be a lowercase id");
      else if (objectives.some((x) => x.id === o.id)) err(`${p}.id`, `duplicate objective id "${o.id}"`);
      if (!(OBJECTIVE_TYPES as readonly unknown[]).includes(o.type)) return err(`${p}.type`, `unknown type ${JSON.stringify(o.type)} (known: ${OBJECTIVE_TYPES.join(", ")})`);
      const type = o.type as ObjectiveType;
      const params = isObj(o.params) ? o.params : {};
      if (o.params !== undefined && !isObj(o.params)) err(`${p}.params`, "must be an object");
      const out: ObjectiveDef["params"] = {};
      for (const k of ["item", "zone", "target"] as const) {
        if (params[k] === undefined) continue;
        if (typeof params[k] !== "string" || params[k] === "") err(`${p}.params.${k}`, "must be a non-empty string");
        else out[k] = params[k];
      }
      if (params.targets !== undefined) {
        if (type !== "escape") err(`${p}.params.targets`, "only escape objectives take targets");
        else if (!Array.isArray(params.targets) || params.targets.length === 0 || params.targets.some((t) => typeof t !== "string" || t === "")) err(`${p}.params.targets`, "must be a non-empty array of exit names");
        else if (out.target !== undefined) err(`${p}.params.targets`, "give target or targets, not both");
        else out.targets = [...(params.targets as string[])];
      }
      for (const k of NEEDS[type]) if (out[k] === undefined) err(`${p}.params.${k}`, `required for ${type}`);
      if (params.count !== undefined) {
        if (type !== "steal") err(`${p}.params.count`, "only steal objectives count");
        else if (!isInt(params.count) || params.count < 1) err(`${p}.params.count`, "must be a positive integer");
        else if (params.count > 1) out.count = params.count;
      }
      if (o.optional !== undefined && typeof o.optional !== "boolean") err(`${p}.optional`, "must be a boolean");
      const requires = o.requires ?? [];
      if (!Array.isArray(requires) || requires.some((r) => !isId(r))) err(`${p}.requires`, "must be an array of objective ids");
      objectives.push({
        id: String(o.id),
        type,
        text: typeof o.text === "string" ? o.text : undefined,
        optional: o.optional === true,
        requires: Array.isArray(requires) ? requires.filter(isId) : [],
        params: out,
      });
    });

  const ids = new Set(objectives.map((o) => o.id));
  objectives.forEach((o, i) =>
    o.requires.forEach((r, j) => {
      if (r === o.id) err(`objectives[${i}].requires[${j}]`, "an objective cannot require itself");
      else if (!ids.has(r)) err(`objectives[${i}].requires[${j}]`, `unknown objective "${r}"`);
    }),
  );
  const cycle = findCycle(objectives);
  if (cycle) err("objectives", `requires cycle: ${cycle.join(" -> ")}`);
  if (objectives.length > 0 && objectives.every((o) => o.optional)) err("objectives", "at least one objective must not be optional");

  const stars: StarDef[] = [];
  if (raw.stars !== undefined && !Array.isArray(raw.stars)) err("stars", "must be an array");
  (Array.isArray(raw.stars) ? raw.stars : []).forEach((s: unknown, i) => {
    const p = `stars[${i}]`;
    if (!isObj(s)) return err(p, "must be an object");
    if (s.kind === "finish") return;
    if (typeof s.kind !== "string" || !starKinds.includes(s.kind)) return err(`${p}.kind`, `unknown star kind ${JSON.stringify(s.kind)} (known: finish, ${starKinds.join(", ")})`);
    const id = typeof s.id === "string" ? s.id : isInt(s.star) ? `s${s.star}` : undefined;
    if (!id) return err(p, "needs an id or a star number");
    if (stars.some((x) => x.id === id)) return err(p, `duplicate star id "${id}"`);
    const params: Record<string, number> = {};
    if (isObj(s.params)) for (const [k, v] of Object.entries(s.params)) isInt(v) ? (params[k] = v) : err(`${p}.params.${k}`, "must be an integer");
    if (s.kind === "time" && !(isInt(params.seconds) && params.seconds > 0)) err(`${p}.params.seconds`, "required for time, a positive integer");
    stars.push({ id, kind: s.kind, params, text: typeof s.text === "string" ? s.text : undefined });
  });
  if (stars.length > 2) err("stars", `at most 2 stars besides finish, got ${stars.length}`);

  let pay: PayDef | null = null;
  const rawPay = isObj(raw.contract) ? raw.contract.pay : undefined;
  if (rawPay !== undefined) {
    if (!isObj(rawPay) || !isInt(rawPay.fee) || rawPay.fee < 0) err("contract.pay.fee", "must be an integer >= 0");
    else {
      const bonuses: PayDef["bonuses"] = [];
      (Array.isArray(rawPay.bonuses) ? rawPay.bonuses : []).forEach((b: unknown, i) => {
        if (!isObj(b) || typeof b.kind !== "string" || !isInt(b.amount)) return err(`contract.pay.bonuses[${i}]`, "needs kind and integer amount");
        bonuses.push({ kind: b.kind, amount: b.amount });
      });
      pay = { fee: rawPay.fee, bonuses };
    }
  }

  const receipt: Record<string, string> = {};
  if (raw.receipt !== undefined) {
    if (!isObj(raw.receipt)) err("receipt", "must be an object of variant to text key");
    else for (const [k, v] of Object.entries(raw.receipt)) typeof v === "string" ? (receipt[k] = v) : err(`receipt.${k}`, "must be a string");
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, mission: { id: raw.id as string, objectives, stars, pay, receipt } };
}

function findCycle(objectives: readonly ObjectiveDef[]): string[] | null {
  const by = new Map(objectives.map((o) => [o.id, o]));
  const state = new Map<string, 1 | 2>();
  const stack: string[] = [];
  const visit = (id: string): string[] | null => {
    if (state.get(id) === 2) return null;
    if (state.get(id) === 1) return [...stack.slice(stack.indexOf(id)), id];
    state.set(id, 1);
    stack.push(id);
    for (const r of by.get(id)?.requires ?? []) {
      if (r === id || !by.has(r)) continue;
      const c = visit(r);
      if (c) return c;
    }
    stack.pop();
    state.set(id, 2);
    return null;
  };
  for (const o of objectives) {
    const c = visit(o.id);
    if (c) return c;
  }
  return null;
}
