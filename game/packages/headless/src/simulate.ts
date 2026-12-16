import { PluginManager, Scheduler, World, stateHash, type ComponentType, type Plugin } from "@llmstealth/core";

interface Counter {
  n: number;
  last: number;
}

const Counter: ComponentType<Counter> = {
  id: "counter",
  defaults: () => ({ n: 0, last: 0 }),
  schema: { n: { kind: "number", int: true }, last: { kind: "number", int: true } },
};

export const SIM_TICKS = 1000;

export class PluginInstallError extends Error {
  constructor(readonly errors: string[]) {
    super(`plugin install failed:\n${errors.map((e) => `  - ${e}`).join("\n")}`);
  }
}

// Plugins add their systems to the hashed sim. Their components and assets are deliberately not registered here: an
// empty component table is part of the hash, so the golden hashes would depend on which asset-only plugins are
// installed. loadContent() validates those against a separate world. When the first system reads a plugin component,
// register components here and re-pin the goldens in that lesson.
export function simulate(seed: number, ticks: number, plugins: readonly Plugin[] = []): string {
  const world = new World(seed);
  world.register(Counter);
  const sched = new Scheduler(world);
  const pm = new PluginManager({ registerComponent() {}, registerSystem: (s, order) => sched.addSystem(s, order) });
  const installed = pm.install(plugins);
  if (!installed.ok) throw new PluginInstallError(installed.errors);
  const e = world.create();
  world.add(e, Counter);
  sched.addSystem({
    id: "test-counter",
    phase: "rules",
    run(ctx) {
      const r = ctx.world.rng.stream("test");
      for (const id of ctx.world.query(Counter)) {
        const c = ctx.world.get(id, Counter)!;
        c.n++;
        c.last = r.int(1000);
        if (c.last % 100 === 0) ctx.bus.emit("counter_hit", { id, last: c.last });
      }
    },
  });
  sched.run(ticks);
  return stateHash(world);
}
