# Architecture: LLM Stealth, real build

Status: design only, 2026-12-15. No code yet. The prototype in `prototype/` stays as the control version; this is a fresh codebase.

## Summary

A deterministic, headless TypeScript simulation (small ECS, fixed tick, seeded RNG, event bus, command queue) that knows nothing about guns, guards or doors. Everything the player sees is data and plugins on top of it: asset definitions (JSON) place entities on a map, gameplay modules register components, systems, actions, senses, behaviours and objectives, and the LLM director is one more removable plugin that only listens to events and issues orders. Renderers (flat 2D now, 3D later) only read the world and never change it. Because the sim is a pure function of map + seed + input log, the same code runs in the browser, in tests, in bots and later on the server to verify replays.

## 1. System diagram

```mermaid
flowchart TB
  subgraph CORE["core (no game words)"]
    W[ECS world]
    SCH[Scheduler<br/>fixed tick, system order]
    RNG[Seeded RNG]
    BUS[Event bus<br/>cause id + hop]
    CMD[Command queue]
    REG[Registries<br/>components, systems, actions,<br/>senses, behaviours, objectives, assets]
    PM[Plugin manager<br/>manifests + deps]
  end

  subgraph CONTENT["content packs (data)"]
    AP[asset defs JSON<br/>door, guard, gun, table ...]
    ART[art pack<br/>sprite ids to images]
    MAPS[map files JSON]
  end

  subgraph GAME["gameplay modules (plugins)"]
    ACT[actions<br/>open, take down, throw ...]
    SEN[senses<br/>vision, hearing]
    AI[behaviours<br/>guard, civilian, captain]
    OBJ[objectives<br/>get item, reach exit]
    SYS[other systems<br/>doors, lights, bodies]
  end

  DIR[director plugin<br/>filter, shortlist, validator, brakes]
  LLM[(LLM: Haiku server<br/>or tiny local net)]

  subgraph VIEW["client shell"]
    INP[input adapters<br/>keyboard, click, bot, replay]
    R2[renderer: canvas 2D]
    R3[renderer: three.js later]
    VIS[visual layer<br/>tints + ambient anims<br/>render clock only]
    UI[HUD, log, menus]
    ED[map editor later]
  end

  subgraph PERSIST["persistence and replay"]
    REC[recorder<br/>seed + input log + LLM answers]
    VER[verifier<br/>headless re-run]
  end

  SRV[(server later<br/>accounts, maps, leaderboard, verify)]

  AP --> REG
  MAPS --> W
  GAME -->|register| REG
  DIR -->|register| REG
  PM --> REG
  INP --> CMD
  CMD --> SCH
  SCH --> W
  W --> BUS
  BUS --> DIR
  DIR <-->|snapshot / pick| LLM
  DIR -->|orders as commands| CMD
  W -. read only .-> R2
  W -. read only .-> R3
  ART --> R2
  ART --> R3
  ART --> VIS
  VIS --> R2
  VIS --> R3
  W -. read only .-> VIS
  BUS --> UI
  ED --> MAPS
  CMD --> REC
  DIR -->|answers recorded| REC
  REC --> SRV
  SRV --> VER
  VER --> SCH
```

Rules the arrows enforce:
- Content and gameplay packages depend on `core`; `core` depends on nothing.
- Renderers, UI and editor read the world. They never write to it except by pushing commands.
- Tints and ambient animations live in the visual layer inside the renderers. They read component state (phone ringing, guard alert) and use the render clock only; no sim RNG, no sim writes.
- The director never touches components. It reads events and pushes `order` commands, the same kind of command a player input becomes.

## 1b. Boundary rules: core versus plug-and-play

Everything except the core is plug-and-play. The core is the ECS world, fixed tick scheduler, RNG, event bus, command queue and the Action, System, Component and AssetDef registries. It is pure TypeScript and runs unchanged in the browser, in Node (bots, server replay) and in a Web Worker.

Core may import:
- the TypeScript standard library (`Map`, `Set`, `Array`, typed arrays, `JSON`, `Math` limited to the deterministic subset in section 4);
- other files inside `packages/core`.

Core may not import or touch:
- three.js, PixiJS or any engine, `document`, `window`, `canvas`, `WebGL`, `fetch`, `localStorage`, `requestAnimationFrame`, Node built-ins (`fs`, `net`), `Date.now`, `performance.now`, `Math.random`;
- any other package in this repo (`schema`, `content-*`, `gameplay-*`, `render-*`, `client`, `director`, `editor`, `server`).

Adapters and plugins (renderer, input, audio, UI, art packs, editor, director, persistence, server) only do three things: read read-only state snapshots (`WorldView`), subscribe to events, and send `Command`s. None of them mutates the world directly.

Enforcement:
- `packages/core/package.json` has no dependencies and `tsconfig` sets `"lib": ["ES2022"]` with no `DOM` and `"types": []`, so a DOM or Node API fails to compile.
- ESLint `no-restricted-globals` and `no-restricted-properties` ban the names above inside `core`, `schema`, `gameplay-*` and `content-*`.
- `dependency-cruiser` rules in CI: `core` has no outgoing edges; `gameplay-*` and `content-*` may not import `render-*`, `client`, `director` or `server`; `render-*` may not import `gameplay-*`.
- A CI job loads `core` plus the gameplay plugins in a bare Node VM context with no globals and runs the 1000-tick hash test; it fails if anything reaches for a missing global.

### Swapping the renderer

Going from the flat 2D top-down view to a three.js 3D isometric view is a new renderer plugin plus a new art pack that maps the same sprite ids to models. No gameplay package, map, asset JSON or core file changes, and recordings made under one renderer verify under the other because the view never writes. The same holds for swapping input (touch, gamepad), audio, UI frameworks or the persistence backend.

Honest limit: the plug-and-play boundary is the JavaScript runtime. Moving to a non-JS engine (for example Unity or Godot with C#) would mean porting the core and gameplay code, or running them as JS or WASM inside that engine and talking to it through the same snapshot, event and command interfaces. Within the web (Canvas2D, three.js, PixiJS, a Worker, a Node server) every swap is plug-and-play.

## 2. Per-tick flow

One tick is a fixed step (default 20 Hz sim, render interpolates at 60 fps).

```mermaid
sequenceDiagram
  participant IN as Input / bot / replay
  participant Q as Command queue
  participant S as Scheduler
  participant V as Action validation
  participant SYS as Systems (fixed order)
  participant B as Event bus
  participant D as Director plugin
  participant R as Renderer

  IN->>Q: raw input mapped to commands (tick N)
  S->>Q: drain commands for tick N
  Q->>V: command {actor, type, payload}
  V-->>Q: reject (event action_refused) or accept
  V->>SYS: accepted: action.start()
  Note over SYS: 1 intents (AI behaviours, orders)<br/>2 actions tick<br/>3 movement and collision<br/>4 world rules (doors, lights, bodies)<br/>5 senses (vision, hearing)<br/>6 reactions (suspicion, states)<br/>7 objectives and win/lose
  SYS->>B: events (each with cause id, hop)
  B->>D: filtered events (end of tick)
  D-->>Q: order commands for tick N+k (answers logged)
  S->>R: world snapshot (read only)
  R-->>R: draw at 60 fps, interpolate
```

Event delivery is queued: events emitted during tick N are delivered at the end of tick N and handled by listeners in registration order, so no listener runs inside another system's step. Systems that react to events do so at their slot in tick N+1.

## 3. Interfaces (TypeScript)

All in `packages/core`. Short and real; the full types live in code.

### 3.1 ECS and components

```ts
export type EntityId = number;

export interface ComponentType<T> {
  id: string;                 // "transform", "door", "vision" ...
  defaults: () => T;          // fresh object every time, never shared
  schema: JsonSchema;         // validates asset JSON and map files
  // serialise only what differs from defaults; keeps saves and replays small
  serialize?(v: T): unknown;
}

export interface World {
  create(components?: Record<string, unknown>): EntityId;
  destroy(e: EntityId): void;
  get<T>(e: EntityId, c: ComponentType<T>): T | undefined;
  add<T>(e: EntityId, c: ComponentType<T>, v?: Partial<T>): T;
  remove(e: EntityId, c: ComponentType<unknown>): void;
  // always iterates in ascending EntityId order: required for determinism
  query(...c: ComponentType<unknown>[]): Iterable<EntityId>;
  readonly tick: number;
  readonly rng: Rng;          // the ONLY source of randomness
}
```

### 3.2 System

```ts
export interface System {
  id: string;
  phase: Phase;               // "intent" | "action" | "move" | "rules" | "sense" | "react" | "objective"
  after?: string[];           // ordering inside a phase, resolved once at startup
  run(ctx: TickContext): void;
}

export interface TickContext {
  world: World;
  bus: EventBus;
  dt: number;                 // constant, from the tick rate
  registry: Registry;
}
```

### 3.3 Event bus

```ts
export interface GameEvent<P = unknown> {
  type: string;               // "door_opened", "body_found" ...
  tick: number;
  cause: string;              // id of the chain this event belongs to
  hop: number;                // 0 for a root cause; reactions add 1
  payload: P;
}

export interface EventBus {
  emit<P>(type: string, payload: P, parent?: GameEvent): GameEvent<P>; // copies cause, hop+1
  on(type: string | "*", fn: (e: GameEvent) => void): () => void;
}
```

Brakes from DESIGN.md (hop limit, one reaction per cause, cooldowns, caps) live in one `core/brakes` helper that reaction code calls (`brakes.allow(npc, event)`), so every behaviour gets them the same way.

### 3.4 Action

The one interface for every verb, for the player, NPCs and the director.

```ts
export interface Action<Params = unknown> {
  id: string;                          // "open_door", "take_down", "throw", "radio_call"
  // Who can do what to which kind of target. Matched against components, not asset ids.
  actorRequires: string[];             // component ids, e.g. ["mover"]
  targetRequires?: string[];           // e.g. ["door"]
  cost: { time: number; noise?: number; items?: string[] };
  interruptible: boolean;
  emits: string[];                     // declared event types, checked in tests

  // Pure check, no side effects. Returns a reason code for the UI and the validator.
  canDo(ctx: ActionContext<Params>): true | { refused: string };
  start(ctx: ActionContext<Params>): void;
  // Runs each tick until it returns "done". May return "failed".
  tick(ctx: ActionContext<Params>): "running" | "done" | "failed";
  end(ctx: ActionContext<Params>, why: "done" | "failed" | "interrupted"): void;
}

export interface ActionContext<P> extends TickContext {
  actor: EntityId;
  target?: EntityId;
  params: P;
  cause: GameEvent | null;
}

export interface Command {              // the only way anything changes from outside the sim (packages/core/src/commands.ts)
  tick: number;                         // applied in this tick; the queue drains in (tick, push order)
  source: string;                       // "input" | "ai" | "director" | "script"
  actor: number;                        // entity id
  type: string;                         // action id ("move", "interact") or "cancel"
  payload?: unknown;                    // checked by the action's parse() before anything else sees it
}
```

Built-in commands (base.actions, packages/actions):

| type | payload | effect |
|---|---|---|
| `move` | `{ ix, iy, mode? }`: intent -127..127 per axis, mode `sneak` / `walk` (default) / `run` | sets the actor's Mover intent; `base.collision-move` does the step. A zero intent ends the move. |
| `interact` | `{ verb? }`, absent = the target's first verb | picks the nearest enabled interactable in reach and in the facing cone, runs for the verb's ticks, then emits `interact {actor, target, verb, tick}`. `rules.world` turns that into door, switch, pickup, hide and exit events. |
| `cancel` | none | ends the running action. |

A refused command emits `action_refused {actor, action, reason, tick}`. There is no `target` field: the action finds its target from the actor's position and facing, so a recorded command replays the same way.

An asset offers actions by id (section 3.5). The UI lists `canDo` results for the nearby or clicked entity, so a table with no `hideUnder` action offered simply has no such menu entry.

### 3.5 AssetDef (data, JSON)

```ts
export interface AssetDef {
  id: string;                          // "door.basic"
  label: string;
  category: "structure" | "prop" | "device" | "item" | "character";
  extends?: string;                    // inherit another def, override fields
  components: Record<string, unknown>; // componentId -> values over defaults
  actions?: string[];                  // action ids this asset offers to others
  tags?: string[];                     // "metal", "heavy"; used by behaviours and the shortlist
  art: { sprite: string; size?: [number, number]; layer?: "floor" | "object" | "overhead"; visual?: Visual };
  editor: {
    palette: string;                   // group in the editor palette
    footprint: [number, number];       // tiles
    rotatable: boolean;
    params: Array<{ key: string; label: string; type: "number" | "string" | "bool" | "entityRef" | "enum"; options?: string[] }>;
  };
}
```

A map file is `{ size, tiles, entities: [{ asset, at, rot, overrides, id? }], routes, objectives, seed }`. Nothing in it is code.

### 3.6 Senses and perception

```ts
export interface Sense {
  id: string;                          // "vision", "hearing"
  // Producers: what an entity gives off. Consumers: who can perceive it.
  senderComponents: string[];          // "visible", "noisy"
  receiverComponents: string[];        // "vision", "hearing"
  // Called per receiver per tick; emits "perceived" events with strength 0..1.
  scan(ctx: TickContext, receiver: EntityId, emit: (p: Perception) => void): void;
}

export interface Perception {
  receiver: EntityId;
  subject: EntityId;
  sense: string;
  strength: number;                    // 0..1
  at: { x: number; y: number };
  label: string;                       // "player", "body", "door_open", "noise"
}
```

Vision, hearing and the CCTV feed are the same interface. A camera is an entity with `vision` and a `reports_to` link; the operator behaviour listens for its perceptions.

### 3.7 Behaviour (AI)

```ts
export interface Behaviour {
  id: string;                          // "guard.patrol", "civilian.work", "captain.supervise"
  // Chooses the next Command from beliefs. Pure given world + rng.
  decide(ctx: TickContext, self: EntityId, memo: Memo): Command | null;
  // Reactions to perceptions and events, subject to brakes.
  react?(ctx: TickContext, self: EntityId, ev: GameEvent | Perception): void;
  // Order types the director may send this behaviour; used to build shortlists.
  accepts?: string[];                  // "search_room", "post_at", "hold"
}
```

A guard, a civilian and a captain are three AssetDefs that name different behaviour ids plus different component values (vision range, route, rank, traits). A new NPC type is a new JSON file when it reuses behaviours, a new behaviour module when it does not.

### 3.8 Objective

```ts
export interface Objective {
  id: string;                          // "obtain_item", "reach_zone", "eliminate", "escape_with"
  paramsSchema: JsonSchema;            // editor builds the form from this
  init(ctx: TickContext, p: unknown): ObjectiveState;
  update(ctx: TickContext, st: ObjectiveState): "active" | "done" | "failed";
  describe(p: unknown): string;        // HUD text, tutorial text
}
```

A map lists objectives as `{ type, params, requires?: [ids] }`. Win and lose are computed only from objective states and a `caught` rule, never hard-coded.

### 3.9 Renderer and input

```ts
export interface Renderer {
  id: string;                          // "canvas2d", "three-ortho"
  mount(el: HTMLElement, art: ArtPack): void;
  // Gets a read-only view and the interpolation alpha. Must not mutate the world or call rng.
  draw(view: WorldView, alpha: number, overlays: Overlay[]): void;
  pick(screenX: number, screenY: number): { x: number; y: number; entity?: EntityId };
  dispose(): void;
}

// packages/input: devices bind to logical actions (moveUp.., sneak, run, interact, gadget, takedown, pause) as data.
export class InputSampler {
  constructor(actor: number, bindings?: Bindings);
  // Called once per tick with the current raw frame (keys, mouse, pad). Pure: emits a `move` command only when the
  // intent changes and press commands on their down edge; client-only actions (pause) never become commands.
  poll(tick: number, now: RawFrame): Command[];
}
```

A bot or replay feeds the same queue directly; the headless play harness (`packages/headless/src/play.ts`) runs a scripted list of `go` waypoints and `use` steps as `move` / `interact` commands.

`Overlay` is how modules draw extras (vision cones, noise rings, debug paths) without the renderer knowing about guards: a module registers `{ layer, draw(view, api) }` against the renderer capability set.

### 3.9b Visual: tint and ambient animation (render only)

```ts
export interface Visual {
  // Base tint per instance; first matching rule wins. Colours are palette keys, not hex, so themes can swap them.
  tint?: Array<{ when?: Condition; color: string; mix?: number }>;
  // Sprite state map: component value -> sprite id (door open / closed).
  states?: Array<{ when: Condition; sprite: string }>;
  ambient?: AmbientAnim[];
}

export interface AmbientAnim {
  id: string;                          // "sway", "shake", "pulse", "ring_waves", "sweep", "spin", "flicker", "puff"
  when?: Condition;                    // reads components, e.g. { "phone.ringing": true }; absent = always
  params: Record<string, number | string>; // amplitude, hz, color key, radius ...
  layer?: "under" | "over";            // waves and alert rings go under or over the sprite
}

export type Condition = Record<string, string | number | boolean | { gt?: number; lt?: number }>;

export interface AnimKind {            // registered by renderer or a visual plugin; each renderer implements the kinds it supports
  id: string;
  // t = render time in seconds, phase = hash(entity id) so neighbours do not move in step.
  // Must not touch the sim, the sim RNG or Math.random-seeded sim state.
  apply(ctx: DrawCtx, e: EntityView, p: AmbientAnim["params"], t: number, phase: number): void;
}
```

Rules: `t` comes from the render clock, `phase` from the entity id, noise from a render-local RNG. A renderer that lacks an `AnimKind` skips it. A headless run has no visual layer at all, and the state hash is identical with it on or off (tested, PLAN step 11). Footstep puffs and similar are spawned from sim events (`footstep`) but live in a render-side particle list that the sim never reads.

### 3.10 Plugin manifest

```ts
export interface PluginManifest {
  id: string;                          // "stealth-basic", "director"
  version: string;
  requires?: Record<string, string>;   // plugin id -> semver range
  provides: {
    components?: ComponentType<any>[];
    systems?: System[];
    actions?: Action[];
    senses?: Sense[];
    behaviours?: Behaviour[];
    objectives?: Objective[];
    assets?: AssetDef[];               // packs may also ship assets as .json files
    overlays?: Overlay[];
    inputs?: InputAdapter[];
  };
  // Runs after all registries are filled and before the first tick.
  install?(reg: Registry, bus: EventBus): void | (() => void);
}
```

The plugin manager sorts by `requires`, rejects duplicate ids, runs `install`, and validates every asset against the component schemas. Switching a plugin off (director, a feature) means not installing it, which is also how the control runs in tests are made.

### 3.11 Director plugin

```ts
export interface DirectorPlugin {
  triggers: Array<{ event: string; priority: number; filter(e: GameEvent, w: WorldView): boolean }>;
  buildShortlist(trigger: GameEvent, w: WorldView): Option[];   // 1..4 valid, ranked by code
  decide(snapshot: Snapshot, options: Option[]): Promise<Pick>; // LLM server | tiny net | rules
  validate(pick: Pick, w: WorldView): true | { rejected: string }; // dry run on a copy of the world
  fallback(trigger: GameEvent, w: WorldView): Pick;
}
```

An accepted pick becomes one or more `Command`s with `source: "director"`. The picked answer is stored in the recording with the tick it was applied (section 4).

## 4. Determinism

Rules:
1. **Fixed tick.** The sim advances by a constant `dt`. The render loop may run at any rate; it only draws.
2. **One RNG.** `world.rng` (mulberry32, same as the prototype) is the only random source. `Math.random`, `Date.now` and `performance.now` are banned in `packages/core`, `gameplay` and `content` by a lint rule. Streams are split by name (`rng.stream("ai")`) so adding a new consumer does not shift the numbers of an old one.
3. **Stable order.** Queries iterate by ascending entity id. Systems run in a fixed, resolved order. No iteration over `Map` or `Set` keyed by object identity, no floating point reductions whose order depends on hash order.
4. **All outside influence is a command.** Keyboard, bot, replay file, director order: each is a `Command` stamped with the tick it is applied.
5. **Recording** = `{ engineVersion, mapHash, pluginVersions, seed, commands[], llmAnswers[] }`. Commands from `source: "ai"` are not stored because they are regenerated by the sim.
6. **Replay verify** = headless run from the recording; the result must reproduce the final state hash (hash of components in id order, every 60 ticks plus the end) and the objective result. The server runs exactly this.

Never non-deterministic:
- **Rendering and UI.** They read only. Camera shake, particles and interpolation use their own RNG that never touches the world.
- **The LLM.** Network answers arrive at an unknown time. The director gets its answer, picks the tick it will apply it (arrival tick + fixed lag, minimum a few ticks), and the pick is written into `llmAnswers` with that tick. Replays inject the stored answers; they never call a model. The tiny local net is deterministic itself, but its answers are recorded the same way so one verifier handles both.
- **Floating point.** Same JS engine family gives the same results for `+ - * /` and `Math.sqrt`; avoid `Math.sin/cos/pow` in sim code or wrap them in a lookup table (they may differ between engines). The server verifier runs Node (V8), the same as Chrome. Firefox and Safari clients still verify because the server, not the client, is the judge. Add a cross-browser trajectory test to CI (step 8 in PLAN).
- **Wall-clock timers** (cooldowns are in ticks, not milliseconds).

## 5. Examples: three assets, no core change

Components used (`transform`, `door`, `lockable`, `interactable`, `phone`, `noisy`, `mover`, `vision`, `rank`, `routine`, `inventory`, `health`, `faction`) are registered by gameplay plugins. The three files below are complete.

`door.basic.json`
```json
{
  "id": "door.basic",
  "label": "Door",
  "category": "structure",
  "components": {
    "transform": { "w": 1, "h": 0.2 },
    "door": { "open": false, "blocksSight": true, "blocksMove": true },
    "lockable": { "locked": false, "keyId": null },
    "interactable": { "range": 1.2 }
  },
  "actions": ["open_door", "close_door", "lock_door", "unlock_door", "peek"],
  "tags": ["structure"],
  "art": { "sprite": "door.closed", "layer": "object" },
  "editor": {
    "palette": "Structure",
    "footprint": [1, 1],
    "rotatable": true,
    "params": [
      { "key": "lockable.locked", "label": "Locked", "type": "bool" },
      { "key": "lockable.keyId", "label": "Key", "type": "entityRef" }
    ]
  }
}
```

`telephone.desk.json`
```json
{
  "id": "telephone.desk",
  "label": "Telephone",
  "category": "device",
  "components": {
    "transform": { "w": 0.4, "h": 0.3 },
    "phone": { "line": "internal", "ringing": false, "cut": false },
    "noisy": { "ringLoudness": 6 },
    "interactable": { "range": 1.0 }
  },
  "actions": ["use_phone", "cut_line", "ring_as_lure"],
  "tags": ["device", "comms"],
  "art": {
    "sprite": "telephone.desk",
    "layer": "object",
    "visual": {
      "tint": [{ "color": "device.cream" }],
      "ambient": [
        { "id": "shake", "when": { "phone.ringing": true }, "params": { "amp": 0.04, "hz": 14 } },
        { "id": "ring_waves", "when": { "phone.ringing": true }, "layer": "under", "params": { "radius": 1.6, "hz": 1.5, "color": "ui.warn" } }
      ]
    }
  },
  "editor": {
    "palette": "Devices",
    "footprint": [1, 1],
    "rotatable": true,
    "params": [{ "key": "phone.line", "label": "Line", "type": "enum", "options": ["internal", "outside"] }]
  }
}
```

`captain.basic.json`
```json
{
  "id": "captain.basic",
  "label": "Captain",
  "category": "character",
  "extends": "npc.humanoid",
  "components": {
    "vision": { "range": 9, "fovDeg": 100 },
    "rank": { "level": 2, "commands": ["guard"] },
    "faction": { "id": "security" },
    "traits": { "vigilance": 0.7, "discipline": 0.9, "chattiness": 0.3 },
    "routine": { "behaviour": "captain.supervise", "route": null },
    "inventory": { "keys": ["*"] }
  },
  "actions": ["take_down", "question", "pickpocket"],
  "tags": ["human", "armed_optional"],
  "art": {
    "sprite": "char.captain",
    "layer": "object",
    "visual": {
      "tint": [
        { "when": { "ai.state": "alert" }, "color": "state.alert", "mix": 0.35 },
        { "color": "role.captain" }
      ],
      "ambient": [
        { "id": "sway", "params": { "amp": 0.02, "hz": 0.4 } },
        { "id": "alert_ring", "when": { "ai.state": "alert" }, "layer": "under", "params": { "radius": 0.9, "hz": 2 } }
      ]
    }
  },
  "editor": {
    "palette": "Characters",
    "footprint": [1, 1],
    "rotatable": true,
    "params": [
      { "key": "routine.route", "label": "Patrol route", "type": "entityRef" },
      { "key": "traits.vigilance", "label": "Alertness", "type": "number" }
    ]
  }
}
```

Adding a "safe", a "dog" or a second kind of camera is one new JSON file when the components and actions it names already exist. If it needs a new verb (say `crack_safe`), the cost is one new `Action` in a gameplay plugin, still no core change.

## 6. Folder and package layout

pnpm workspace monorepo, TypeScript project references. New folder next to the prototype: `game/` (name provisional).

```
game/
  packages/
    core/            ECS, scheduler, rng, bus, brakes, command queue, registry, plugin manager, hashing. No DOM, no Node APIs.
    schema/          JSON schemas and validators for assets, maps, recordings (shared by editor and server)
    content-base/    asset JSON + art manifest for the first set (door, guard, table, gun ...)
    gameplay-stealth/ components, actions, senses, behaviours, objectives, systems for the first set
    director/        trigger filter, shortlist, validator, brakes, backends (server, tiny net, rules)
    render-canvas2d/ flat top-down renderer
    render-three/    optional, later: three.js orthographic renderer
    client/          browser shell: loop, input adapters, HUD, plugin wiring, art loading (Vite app)
    headless/        Node runner: bots, soak tests, replay verifier, batch for distillation
    editor/          later: map editor app
  apps/
    web/             Vite entry that composes client + chosen plugins
    server/          later: accounts, maps, leaderboards, verify endpoint, director proxy
  art/               art packs: flat-icons (now), topdown-sprites (later); manifest.json per pack
  maps/              tutorial and test maps as JSON
  docs/              this folder
```

Dependency direction: `core` <- `schema` <- (`content-base`, `gameplay-stealth`, `director`, `render-*`) <- (`client`, `headless`, `server`). A lint rule (`dependency-cruiser`) enforces it. `gameplay-stealth` may not import `director` or any renderer. `core` may not import anything.

## 7. Tech choices

| Area | Choice | Reason |
|---|---|---|
| Language | TypeScript, strict | Shared types between sim, editor and server; matches the owner's stack. |
| Workspace | pnpm workspaces; `minimumReleaseAge` 25 days, no install scripts | Proven supply-chain setup (software-learnings SL-10-PNPM-10-MINIMUMRELEASEAGE). |
| Bundler / dev | Vite | Fast, native TS, used elsewhere by the owner (b2be2e frontend). Library packages build with `tsc` project references, only `apps/web` uses Vite. |
| ECS | **Own small ECS** (about 200 lines) in `core` | See 7.1. |
| Renderer, first | **Canvas2D** behind the `Renderer` interface | See 7.2. |
| Renderer, second | three.js orthographic, `render-three` | Proves the swap; reuses what `prototype/game3d` already learned. |
| Test runner | Vitest (unit, in-process sim tests) + Playwright (one smoke test per renderer) | Same Vite config, TS without a build step. Sim tests need no browser. |
| Headless sim | Node, `packages/headless` imports the same `core` + plugins | Bots, soak runs (L-GAME-13), replay verification and distillation data all use it; the future server reuses it. |
| Pathfinding | Own grid A* on the map tiles, with a door-aware cost layer | The prototype already needs no library; a library adds float-order risk for determinism. Navmesh only if maps go non-grid. |
| Schemas | JSON Schema, validated with one small validator (ajv or zod-to-JSON-schema) | One source for editor forms, asset load checks and server checks. |
| Director backend | Same as prototype: local Node server holds the key; tiny net as client option | L-GAME-16 and L-GAME-19, both measured. |

### 7.1 ECS: own vs bitECS vs miniplex

- **bitECS**: fastest, but data is typed-array columns of numbers. Our components carry strings, lists (routes, inventory, keys), nested objects and asset-defined fields from JSON. Forcing that into numeric stores means side tables, and the speed is not needed at a few hundred entities.
- **miniplex**: friendly and object-based, but queries are reactive sets with no iteration order guarantee we control, and archetype changes happen while you iterate. Both are things we need exact control over for determinism.
- **Own ECS**: component stores are `Map<EntityId, T>` per type plus a sorted entity list; `query` returns ids in ascending order; structural changes (add, remove, destroy) are deferred to the end of the phase so iteration is stable. It serialises straight to JSON and hashes easily. Cost: we maintain about 200 lines and write its tests. At 100 to 500 entities per map that is the better trade. If a map ever needs thousands of entities, the `World` interface lets us swap the store behind it.

### 7.2 Renderer: three.js orthographic vs PixiJS vs Canvas2D (honest)

- **Canvas2D**: zero dependencies, small, and it already produced the flat floor-plan look and the cached static layer pattern (L-GAME-15). Hundreds of sprites per frame are fine. Weak points: no GPU effects, large dark-room lighting is done by hand, and many full-screen overlays cost fill rate.
- **PixiJS (WebGL)**: better for thousands of sprites, filters and smooth lighting masks. It adds a dependency and a WebGL context for a game that does not need the speed yet.
- **three.js orthographic**: the user's preference and the natural path to 3D, and the prototype already ran this (game3d). But for a flat 2D look it brings a scene graph, materials and lighting to do what a canvas does in a few lines, the bundle is larger (hundreds of KB), and 2D text, icons and thin lines are harder to get crisp. It earns its cost only when we want real 3D assets.

Recommendation: ship Canvas2D first (fastest route to prove gameplay), build `render-three` as the second renderer at plan step 20 so the swap is proven early and the interface cannot rot. The user's three.js preference is met by the interface, not by making it the first renderer. This is flagged as a decision for the user.

## 8. How the prototype maps onto this

| Prototype (layer2.html / director/) | New design |
|---|---|
| `stealthBus` with `on('*')` | `core/EventBus`, same API, plus `cause` and `hop` as required fields (L-GAME-12). |
| `hook.*` points ("L1 HOOK", "L2 HOOK": solids, visRange, endState, drive, pause, gSpd...) | Replaced by registries. A "hook" is now a typed extension point a plugin fills: systems for ordering, `Sense` modifiers for vision range, `Behaviour.accepts` plus `Command source:"director"` for orders. No plugin edits another's code. |
| Feature registry (`fmts`, `draws.floor/shade/walls/top`, on/off per feature) | Plugin manager (install or skip) plus renderer `Overlay` registry (layers `floor`, `shade`, `walls`, `top`). |
| `notice` order event, `hook.drive` sticky orders (L-GAME-11, L-GAME-18) | `order` commands with an `Order` component on the NPC; the behaviour obeys it until expiry. "Known" stays a property of the body entity. |
| mulberry32 and `?seed=N` | `world.rng` with named streams, seed stored in the map run and the recording. |
| `director/lib.mjs` shortlist, enum-from-ids schema, `renderSnapshot`, `checkSnapshot` | `director` package: same prompt and schema code, ported; options remain positional ids `o1..o4` (L-GAME-17). |
| Validator (flood fill reachability, permanent-change budget) | `director.validate`: dry run on a cloned world with the same reachability check and ration counter. Also reused by the editor's "is this map solvable" check. |
| Brakes (cause id, hop, cooldown, queue by priority) | `core/brakes` helper plus the director's priority queue (L-GAME-21). |
| `playtest/` planner bot with time-aware A* | `headless` bot as an `InputAdapter`; strategies stay data (a list of waypoints and actions). The same bot is the editor's auto-check. |
| `distill/` situation logger and tiny net | `headless` batch job writes situations from the new sim; the net becomes a `decide` backend. Retrain on new data because inputs change. |
| Mission (document, exit zone), stats | `Objective` plugins (`obtain_item`, `reach_zone`, `escape_with`). |
| Rooms, doors, cabinets, guards in code | Map JSON + AssetDefs. The prototype map is the first test map. |
| `game3d` three.js view | First draft of `render-three`. |

The prototype is not deleted and not edited. When the new build can load a map equal to layer 2, the two are run side by side as a regression check (step 13 in PLAN).

## 9. Art pipeline hook

- Assets never name an image file. They name a sprite id (`"art": { "sprite": "telephone.desk" }`).
- An **art pack** is a folder with `manifest.json`: `{ id, grid, sprites: { "<id>": { file, anchor, size, rotatable, frames? } }, fallback }` plus images (SVG or PNG atlas).
- The renderer asks `art.get(spriteId, state)`. State comes from a small optional map on the asset (`"states": { "open": "door.open" }`), driven by components (the door's `open` value picks the sprite).
- Missing id falls back to the pack's `fallback` (a labelled box) and logs a warning, so a new asset is playable before it has art.
- Packs stack: the player or map can choose `flat-icons` now, later `topdown-sprites`, and a 3D renderer maps the same ids to models (`"model": "door.glb"` in the same manifest). Nothing in the sim changes.
- **Colour (tint):** colours are palette keys (`role.guard`, `role.captain`, `role.civilian`, `state.alert`, `state.suspicious`, `room.dark`). A palette file per theme maps keys to hex, so a theme or team palette swaps every asset at once. Tint rules live in the asset's `visual.tint`, chosen per instance (map overrides can set `visual.tint[0].color`) and per state through `when` conditions. Dark rooms multiply a shade colour in the renderer; it is not a sim light value copy.
- **Ambient animation:** `visual.ambient` lists looping effects by id: character sway or breathing, head turn, lamp glow pulse, monitor flicker, radio sound waves, phone ring shake, CCTV sweep, ceiling fan spin, door swing, footstep puffs, alert ring around a guard. Conditions read component state (phone ringing, guard alert), but the effect is drawn with render time only. The first pack implements a small set (`sway`, `shake`, `pulse`, `ring_waves`, `sweep`, `spin`, `flicker`, `alert_ring`); a new one is one `AnimKind` in the renderer.
- **Planned art source:** top-down sprites rendered from the Kenney Furniture Kit and Quaternius characters (both CC0), plus game-icons.net SVGs (CC BY 3.0, credit required) for telephone, CCTV, fuse box, keycard, document, light switch. Each pack manifest carries `source`, `license` and `credit` per sprite, and the client has a Credits screen generated from them, so the CC BY credits cannot be forgotten. Icons are tintable by design (single-colour SVG uses `currentColor`).
- First pack: `flat-icons`, SVG drawn to match mockup 01 (thin walls, room labels, distinct icons per object), original, no third-party art. A CC0 pack (Kenney, Quaternius, as in the prototypes) can be added as a second pack, with the license file kept next to it. Source and license are recorded in the manifest.

## 10. Later product features and why the design does not block them

- **Map editor:** reads `AssetDef.editor` and `ComponentType.schema` to build the palette and property forms; writes the same map JSON the game loads. Floors: `transform.floor` plus per-floor tile layers and `stairs` assets; the sim already treats position as `(x, y, floor)` with floor 0 by default.
- **Beat your own map:** the editor runs the game, the recorder produces `{seed, commands, llmAnswers}`, the server runs `headless` verify, and only then flips the map to "published". Maps are content-hashed so a verified recording is bound to one map version. Publishing with the director on requires the stored answers, which is why they are recorded.
- **Accounts, shared maps, leaderboards:** server concerns around the same JSON files. Score is computed from objective states plus time in the verified run, never trusted from the client.
- **Tutorials and levels:** maps plus scripted hints implemented as `Objective`s and an overlay plugin.
- **Multiplayer (layer 5):** the sim is already server-runnable and command-driven; clients send commands, the server returns state diffs.
