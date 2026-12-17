# @llmstealth/director

The director: when something notable happens (a body found, the power cut, ...), it adds one order on top of the
guards' own reactions. A model, or plain code, picks the order from a short list that code builds and checks. This
is the old prototype's layer 2 (`prototype/layer2.html`, `director/`) ported into the deterministic engine as a
plugin (`director.core`, kind `director`).

## Flow

1. **Triggers** (`triggers.ts`, data): an event name mapped to a trigger kind, a cause field, a finder and where it
   happened. `body_found`, `power_cut`, and the planned `guard_missing`, `door_noticed`, `disguise_suspected`.
2. **Brakes** (`brakes.ts`): one call per cause, a shared 15 s cooldown, one call in flight. A busy director queues up
   to 3 triggers by priority (body > disguise > power > missing > door); a queued one older than 30 s, or resolved
   by then (`DirectorWorld.stillRelevant`), is dropped. Every skip is a `director_skipped` event.
3. **Shortlist** (`shortlist.ts`): up to 3 orders from a per-trigger priority list, then "everyone holds" last. With
   2 or more guards alert, positional orders (post at objective, post at exit, pair sweep) move up. Order kinds:
   `post_exit`, `post_objective`, `pair_sweep`, `search`, `restore`, `check_containers`, `hold`. The world view has
   no player field, and a trigger whose payload carries the intruder's position is placed at the observer instead.
4. **Backend** answers with a pick, a radio line and a reason.
5. **Validator** (`validate.ts`) dry-runs the pick against the world as it is when the answer lands: in the list,
   guards alive and free, target reachable, power still off, objective still there, no running order on the tag.
   One retry with the reason; a second reject, an error, a timeout or no backend means the **fallback**: the rule
   pick (best non-hold option), re-checked; if nothing is valid, no order (base rules only).
6. **Orders** (`NpcOrderPort`): post 60 s, hold 30 s, sweep, search and check until done, restore until fixed, all
   capped at 90 s. npc reports `interrupted` only when the guard sees the intruder or finds a new body; the clock keeps
   running, and when the guard is `idle` again the director gives the order back.

## Determinism

A model's answer is async and differs from run to run. The sim stays deterministic and replayable because:

- **The only way in is a command.** Every answer, from any backend, becomes a `director.decide` command in the
  scheduler's `CommandQueue`, stamped with a tick. The director system reads it from `ctx.commands` in the `react`
  phase. Nothing else from a backend touches the world.
- **Sync backends** (`rules`, `mock`, `tiny`) are called inside the tick that asked and their command is stamped for
  the next tick. They are pure functions of the request, so tests and bots get the same run every time.
- **Async backends** (`remote`) answer whenever the network does; the result is stamped with whatever tick is next
  when it arrives. That is the one non-deterministic step, and it is recorded.
- **The record.** Pass `record: []` and the director appends every decide command it receives, with its tick. The
  timeout is counted in ticks, so "no answer by tick N" is also a fact of the run, not of wall time.
- **Replay** (`mode: "replay"`, `replayInto(queue, record)`): the director never calls a backend; the recorded
  commands come back at their ticks and the run, state hash included, is the same (tested with an async backend
  answering at random delays).
- The director's own state (causes, cooldown, queue, in-flight request, orders) lives in the `director_state`
  component as one JSON string, so it is in the state hash and the save.

## Backends

One interface, `DirectorBackend` (`backends.ts`):

| name | kind | what |
| --- | --- | --- |
| `rules` | sync | default; best non-hold option |
| `mock` | sync | like `director/lib.mjs` mockPick; can force a kind, an invalid pick, silence or an error |
| `tiny` | sync | slot for the distilled net (`createTinyBackend(model)`); `tinySituation()` builds its input in the shape of `distill/features.js` |
| `remote` | async | POSTs to the existing `director/server.mjs` on 127.0.0.1:8787 (`serverSnapshot()` matches its checks). Code only; not run by tests. |

## Use

```ts
const { plugin, director } = createDirectorPlugin({
  view: (world) => myDirectorWorld(world),   // DirectorWorld adapter over the ECS
  orders: npcOrderPort,                      // NpcOrderPort from npc
  commands: scheduler.commands,
  backend: rulesBackend,                     // or createRemoteBackend(), createTinyBackend(model)
  record,                                    // RecordedDecision[] to save with the run
});
```

## Needed from npc (to integrator)

```ts
type OrderTask =
  | { kind: "post"; x: number; y: number; face: Point }      // walk there, stand, look around facing `face`
  | { kind: "hold"; x: number; y: number }                   // stay here, alert
  | { kind: "sweep"; room: string; points: Point[] }         // visit each point, stop and look at each
  | { kind: "restore"; target: EntityId; x: number; y: number } // go and use the fuse box / switch
  | { kind: "check"; room: string; targets: EntityId[] };   // open each container in turn

interface NpcOrderPort {
  // Take over the guard's goal with the task; false if it cannot (down, chasing, detaining).
  assign(world: World, guard: EntityId, task: OrderTask, tick: number): boolean;
  // Back to the guard's own brain (return to route; wary if a body is known).
  release(world: World, guard: EntityId): void;
  // working | done (swept, fixed, checked) | interrupted (sees the intruder, or found a new body) |
  // idle (holds no order, e.g. dropped it after a chase) | down
  status(world: World, guard: EntityId): OrderStatus;
}
```

The held order must be in a hashed component (e.g. new `Brain` fields), and while one is held minor stimuli (noises,
doors, lights) must not replace it.
