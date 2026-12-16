import { Scheduler, World, stateHash, type ComponentType } from "@llmstealth/core";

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

export function simulate(seed: number, ticks: number): string {
  const world = new World(seed);
  world.register(Counter);
  const sched = new Scheduler(world);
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
