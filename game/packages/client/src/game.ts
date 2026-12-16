import { PluginManager, Scheduler, World, type Plugin } from "@llmstealth/core";
import { Transform, basePlugin } from "@llmstealth/gameplay-base";
import { fitZoom, type ArtPack, type EntityView, type Renderer, type WorldView } from "@llmstealth/render-api";
import type { MapData } from "@llmstealth/schema";
import { FixedStepper } from "./stepper.js";

export const TICK_HZ = 20;

export interface Game {
  world: World;
  scheduler: Scheduler;
  map: MapData;
}

export function createGame(map: MapData, installList: readonly Plugin[] = [basePlugin]): Game {
  const world = new World(map.seed);
  const scheduler = new Scheduler(world, 1 / TICK_HZ);
  const plugins = new PluginManager({
    registerComponent: (t) => world.register(t),
    hasComponent: (id) => world.componentType(id) !== undefined,
    registerSystem: (s, order) => scheduler.addSystem(s, order),
  });
  const installed = plugins.install(installList);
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

// Whole map in view, no follow target: the layer-0 control page has no player to follow.
const FIT_MARGIN_PX = 16;

export function start(game: Game, renderer: Renderer, el: HTMLElement, art: ArtPack): () => void {
  renderer.mount(el, art);
  const stepper = new FixedStepper(1000 / TICK_HZ);
  const t0 = performance.now();
  let last = t0;
  let raf = 0;

  const frame = (now: number) => {
    const { steps, alpha } = stepper.advance(now - last);
    last = now;
    for (let i = 0; i < steps; i++) game.scheduler.step();
    const vp = renderer.viewport();
    const { w, h } = game.map.size;
    const camera = { x: w / 2, y: h / 2, zoom: fitZoom(game.map.size, vp, FIT_MARGIN_PX) };
    renderer.draw({ view: snapshot(game), camera, alpha, time: (now - t0) / 1000 });
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    renderer.dispose();
  };
}
