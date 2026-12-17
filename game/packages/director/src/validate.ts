import type { EntityId } from "@llmstealth/core";
import type { DirectorWorld, OrderOption, Point } from "./types.js";

// Dry run of an order against the world as it is now (an answer may arrive seconds after the shortlist was built).
// Returns why it cannot run, or "" when it can.
export function checkOption(view: DirectorWorld, o: Omit<OrderOption, "id">, takenTags: ReadonlySet<string>): string {
  if (o.kind !== "hold" && takenTags.has(o.tag)) return `${o.tag} is already covered by a running order`;
  if (o.kind !== "hold" && o.assignments.length === 0) return "nobody to send";
  const guards = view.guards();
  const seen = new Set<EntityId>();
  for (const a of o.assignments) {
    const g = guards.find((x) => x.id === a.guard);
    if (!g) return `guard #${a.guard} does not exist`;
    if (g.down) return `${g.name} is down`;
    if (g.seeing) return `${g.name} is busy with the intruder`;
    if (seen.has(a.guard)) return `${g.name} is given two orders`;
    seen.add(a.guard);
    const t = a.task;
    let to: Point | undefined;
    switch (t.kind) {
      case "post":
      case "hold":
        to = t;
        break;
      case "restore":
        if (!view.powerOff().some((s) => s.id === t.target)) return "that power is already back on";
        to = t;
        break;
      case "sweep":
        if (t.points.length === 0) return `nothing to sweep in the ${t.room}`;
        to = t.points[0];
        break;
      case "check":
        if (t.targets.length === 0) return `no containers in the ${t.room}`;
        to = view.positionOf(t.targets[0]!);
        if (!to) return `a container in the ${t.room} is gone`;
        break;
    }
    if (to && !view.reachable(g.id, to)) return `${g.name} cannot reach (${to.x}, ${to.y})`;
  }
  if (o.kind === "post_objective") {
    const post = o.assignments[0]?.task;
    if (post?.kind === "post" && !view.objectives().some((s) => s.x === post.x && s.y === post.y)) return "the objective is gone";
  }
  return "";
}

export function validatePick(view: DirectorWorld, pick: string, options: readonly OrderOption[], takenTags: ReadonlySet<string>): { option?: OrderOption; why: string } {
  const option = options.find((o) => o.id === pick);
  if (!option) return { why: `${pick || "(empty)"} is not in the shortlist` };
  const why = checkOption(view, option, takenTags);
  return why ? { why: `${option.id} ${why}` } : { option, why: "" };
}
