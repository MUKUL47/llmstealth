import { checkParams, type MapIndex, type ParamTable } from "./params.js";

export interface ObjectiveData {
  id: string;
  type: string;
  params: Record<string, unknown>;
  // Objective ids that must be done before this one counts or shows.
  requires?: string[];
  optional?: boolean;
}

export const OBJECTIVE_TYPES: ParamTable = {
  steal: { item: { kind: "entity" } },
  reach: { zone: { kind: "zone" }, floor: { kind: "floor" } },
  escape: { zone: { kind: "zone" }, floor: { kind: "floor", optional: true } },
  eliminate: { target: { kind: "entity" } },
  neutralise: { target: { kind: "entity" }, lethalAllowed: { kind: "bool" } },
  rescue: { target: { kind: "entity" } },
  sabotage: { target: { kind: "entity" } },
  // Tags are not on map entities yet, so only the shape is checked.
  collect: { tag: { kind: "string" }, count: { kind: "int", min: 1 } },
};

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export function checkObjectives(
  list: unknown,
  path: string,
  err: (path: string, msg: string) => void,
  warn: (path: string, msg: string) => void,
  index?: MapIndex,
  types: ParamTable = OBJECTIVE_TYPES,
): void {
  if (!Array.isArray(list) || list.length === 0) return err(path, "must be a non-empty array");

  const ids = new Map<string, number>();
  list.forEach((o: unknown, i) => {
    if (isObj(o) && typeof o.id === "string" && o.id !== "" && !ids.has(o.id)) ids.set(o.id, i);
  });

  const edges = new Map<string, string[]>();
  const optionalIds = new Set<string>();
  const seen = new Set<string>();
  let required = 0;
  list.forEach((o: unknown, i) => {
    const op = `${path}[${i}]`;
    if (!isObj(o)) return err(op, "must be an object");

    const idOk = typeof o.id === "string" && o.id !== "" && !/\s/.test(o.id);
    if (!idOk) err(`${op}.id`, "must be a non-empty string without spaces");
    else if (seen.has(o.id as string)) err(`${op}.id`, `duplicate objective id "${o.id}" (first used at ${path}[${ids.get(o.id as string)}])`);
    else seen.add(o.id as string);

    if (typeof o.type !== "string" || !(o.type in types)) {
      err(`${op}.type`, `unknown objective type ${JSON.stringify(o.type)} (known: ${Object.keys(types).join(", ")})`);
    } else {
      checkParams(o.params, `${op}.params`, types[o.type]!, err, index);
    }

    if (o.optional !== undefined && typeof o.optional !== "boolean") err(`${op}.optional`, "must be true or false when given");
    else if (o.optional === true && idOk) optionalIds.add(o.id as string);
    else required++;

    if (o.requires !== undefined) {
      if (!Array.isArray(o.requires) || o.requires.some((r) => typeof r !== "string")) {
        err(`${op}.requires`, "must be an array of objective ids when given");
      } else {
        o.requires.forEach((r: string, ri) => {
          if (r === o.id) err(`${op}.requires[${ri}]`, `objective "${r}" cannot require itself`);
          else if (!ids.has(r)) err(`${op}.requires[${ri}]`, `unknown objective id "${r}"`);
        });
        if (idOk) edges.set(o.id as string, o.requires.filter((r: string) => ids.has(r) && r !== o.id));
      }
    }
  });

  if (required === 0) err(path, "needs at least one objective that is not optional");

  for (const [id, reqs] of edges)
    for (const r of reqs)
      if (optionalIds.has(r) && !optionalIds.has(id))
        warn(`${path}[${ids.get(id)}].requires`, `required objective "${id}" needs optional "${r}", which makes it effectively required`);

  // Iterative colouring so one cycle is reported once, as a readable path.
  const state = new Map<string, 1 | 2>();
  for (const start of edges.keys()) {
    if (state.has(start)) continue;
    const stack: Array<{ id: string; next: number }> = [{ id: start, next: 0 }];
    state.set(start, 1);
    while (stack.length > 0) {
      const top = stack[stack.length - 1]!;
      const reqs = edges.get(top.id) ?? [];
      if (top.next >= reqs.length) {
        state.set(top.id, 2);
        stack.pop();
        continue;
      }
      const r = reqs[top.next++]!;
      if (state.get(r) === 1) {
        const from = stack.findIndex((s) => s.id === r);
        const cycle = [...stack.slice(from).map((s) => s.id), r];
        err(`${path}[${ids.get(r)}].requires`, `requires cycle: ${cycle.join(" -> ")}`);
      } else if (!state.has(r)) {
        state.set(r, 1);
        stack.push({ id: r, next: 0 });
      }
    }
  }
}
