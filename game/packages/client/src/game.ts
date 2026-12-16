import { PluginManager, Scheduler, World } from "@llmstealth/core";
import { Transform, basePlugin } from "@llmstealth/gameplay-base";
import type { EntityView, Renderer, WorldView } from "@llmstealth/render-api";
import type { MapData } from "@llmstealth/schema";
import { FixedStepper } from "./stepper.js";

export const TICK_HZ = 20;

export interface Game {
  world: World;
  scheduler: Scheduler;
  map: MapData;
}

export function createGame(map: MapData): Game {
  const world = new World(map.seed);
  const scheduler = new Scheduler(world, 1 / TICK_HZ);
  const plugins = new PluginManager({
    registerComponent: (t) => world.register(t),
    hasComponent: (id) => world.componentType(id) !== undefined,
    registerSystem: (s, order) => scheduler.addSystem(s, order),
  });
  const installed = plugins.install([basePlugin]);
  if (!installed.ok) throw new Error(`plugin install failed:\n${installed.errors.map((e) => `  - ${e}`).join("\n")}`);
  const orderErrors = scheduler.resolve();
  if (orderErrors.length > 0) throw new Error(`system order failed:\n${orderErrors.map((e) => `  - ${e}`).join("\n")}`);
  return { world, scheduler, map };
}

export function snapshot(game: Game): WorldView {
  const entities: EntityView[] = game.world.query(Transform).map((id) => {
    const t = game.world.get(id, Transform)!;
    return { id, x: t.x, y: t.y, floor: t.floor, rot: t.rot };
  });
  return { tick: game.world.tick, map: game.map, entities };
}

export function start(game: Game, renderer: Renderer, el: HTMLElement): () => void {
  renderer.mount(el, { id: "none" });
  const stepper = new FixedStepper(1000 / TICK_HZ);
  let last = performance.now();
  let raf = 0;

  const frame = (now: number) => {
    const { steps, alpha } = stepper.advance(now - last);
    last = now;
    for (let i = 0; i < steps; i++) game.scheduler.step();
    renderer.draw(snapshot(game), alpha, []);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    renderer.dispose();
  };
}
