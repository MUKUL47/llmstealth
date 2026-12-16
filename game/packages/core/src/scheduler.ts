import { EventBus } from "./bus.js";
import { CommandQueue, type Command } from "./commands.js";
import { byId } from "./order.js";
import { describeCycles } from "./plugin.js";
import { Registry } from "./registry.js";
import { World } from "./world.js";

export const PHASES = ["intent", "action", "move", "rules", "sense", "react", "objective"] as const;
export type Phase = (typeof PHASES)[number];

export interface TickContext {
  world: World;
  bus: EventBus;
  commands: Command[];
  tick: number;
  dt: number;
}

export interface System {
  id: string;
  phase: Phase;
  // Ids of systems in the same phase that must run first.
  after?: string[];
  run(ctx: TickContext): void;
}

export interface SystemEntry {
  system: System;
  // Plugin install position; systems added without a plugin use -1 and so come first among ties.
  order: number;
}

export type SystemOrderResult = { ok: true; order: Record<Phase, System[]> } | { ok: false; errors: string[] };

const emptyOrder = (): Record<Phase, System[]> => Object.fromEntries(PHASES.map((p) => [p, []])) as unknown as Record<Phase, System[]>;

// Runs once at startup. Per phase it is Kahn's algorithm with the ready set kept sorted by
// (plugin install order, system id), so the result never depends on registration order.
// An `after` naming an unknown system or one in another phase is an error: a silent ignore would
// hide a typo or a renamed system and change the run order without a trace.
export function resolveSystemOrder(entries: readonly SystemEntry[]): SystemOrderResult {
  const errors: string[] = [];
  const byName = new Map(entries.map((e) => [e.system.id, e]));
  const order = emptyOrder();

  for (const phase of PHASES) {
    const nodes = entries.filter((e) => e.system.phase === phase);
    const key = (a: SystemEntry, b: SystemEntry) => a.order - b.order || byId(a.system.id, b.system.id);
    const deps = new Map<string, string[]>();
    for (const n of [...nodes].sort(key)) {
      const list = new Set<string>();
      for (const a of n.system.after ?? []) {
        const target = byName.get(a);
        if (!target) errors.push(`${n.system.id} runs after ${a}, but no such system is registered`);
        else if (target.system.phase !== phase) {
          errors.push(`${n.system.id} (phase ${phase}) runs after ${a} (phase ${target.system.phase}); after only orders systems within one phase`);
        } else list.add(a);
      }
      deps.set(n.system.id, [...list].sort(byId));
    }

    const left = new Map([...deps].map(([id, d]) => [id, d.length]));
    const dependents = new Map<string, string[]>([...deps.keys()].map((id) => [id, []]));
    for (const [id, d] of deps) for (const x of d) dependents.get(x)!.push(id);
    const ready = nodes.filter((n) => left.get(n.system.id) === 0).sort(key);
    const done: SystemEntry[] = [];
    while (ready.length > 0) {
      const n = ready.shift()!;
      done.push(n);
      for (const m of dependents.get(n.system.id)!) {
        const k = left.get(m)! - 1;
        left.set(m, k);
        if (k === 0) {
          ready.push(byName.get(m)!);
          ready.sort(key);
        }
      }
    }
    if (done.length < nodes.length) {
      const finished = new Set(done.map((n) => n.system.id));
      const stuck = [...deps.keys()].filter((id) => !finished.has(id));
      errors.push(...describeCycles(stuck, deps, `system cycle in phase ${phase}`));
    }
    order[phase] = done.map((n) => n.system);
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, order };
}

export class Scheduler {
  readonly bus: EventBus;
  readonly commands = new CommandQueue();
  readonly systems = new Registry<System>("system");
  private readonly owners = new Map<string, number>();
  private resolved: Record<Phase, System[]> | undefined;

  constructor(
    readonly world: World,
    readonly dt = 0.05,
  ) {
    this.bus = new EventBus(() => this.world.tick);
  }

  addSystem(system: System, order = -1): void {
    if (!PHASES.includes(system.phase)) throw new Error(`unknown phase: ${system.phase}`);
    this.systems.register(system);
    this.owners.set(system.id, order);
    this.resolved = undefined;
  }

  // Returns every ordering problem; call it at startup to fail early. step() calls it too if nobody did.
  resolve(): string[] {
    const r = resolveSystemOrder(this.systems.list().map((system) => ({ system, order: this.owners.get(system.id)! })));
    if (!r.ok) return r.errors;
    this.resolved = r.order;
    return [];
  }

  step(): void {
    const tick = this.world.tick;
    const ctx: TickContext = {
      world: this.world,
      bus: this.bus,
      commands: this.commands.drain(tick),
      tick,
      dt: this.dt,
    };
    if (!this.resolved) {
      const errors = this.resolve();
      if (errors.length > 0) throw new Error(`system order is invalid:\n${errors.map((e) => `  - ${e}`).join("\n")}`);
    }
    const order = this.resolved!;
    for (const phase of PHASES) {
      this.world.beginPhase();
      try {
        for (const s of order[phase]) {
          this.bus.source = s.id;
          s.run(ctx);
        }
      } finally {
        this.bus.source = undefined;
        this.world.endPhase();
      }
    }
    this.bus.flush();
    this.world.tick = tick + 1;
  }

  run(ticks: number): void {
    for (let i = 0; i < ticks; i++) this.step();
  }
}
