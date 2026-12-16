# game (real build, step 0)

pnpm workspace holding the engine-free core and a headless runner.

- `packages/core`: own ECS `World`, fixed-tick `Scheduler` (7 phases), `Rng` (mulberry32 with named streams), `EventBus`, `CommandQueue`, `Registry` and `PluginManifest`, `stateHash`. No dependencies, no DOM or Node APIs.
- `packages/headless`: Node script that runs 1000 ticks with a trivial rng-using system and prints the state hash.

## Run

```
pnpm install
pnpm typecheck
pnpm test
pnpm sim -- --seed 1
```

## What step 0 proves

The same seed gives the same hash and a different seed gives a different one, so the core is deterministic and runs without a browser. Nothing here draws anything; the Canvas2D renderer is step 1.
