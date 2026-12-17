# Rewind

Source: `game/packages/headless/src/rewind.ts`, DESIGN.md "Rewind" (2026-12-17) and owner critic-round-1 call 3.

## Rule

When caught, the player can rewind 10 s instead of restarting.

| Difficulty | Rewind |
|---|---|
| Easy | free, stars kept |
| Normal | allowed; any rewind loses the ghost star |
| Hard | none: caught means restart |

Keys: Backspace (pad left bumper) on the caught card; Enter (pad left trigger) restarts.

## How it works

Rewind replays the command log deterministically, not world snapshots (several systems keep per-world state outside the entity store, so snapshots would silently lose it). A second copy of the run trails live play by 15 s and is fed the same command log each frame; a rewind steps that copy forward to 10 s before the catch and swaps it in. The audio engine keeps running, plays a rewind cue and seeds music tension from the replayed guards.

## 3D translation

Needs a deterministic simulation layer (integer, fixed tick, seeded) under the 3D view. If the 3D game uses its engine's float physics for gameplay, deterministic replay breaks; then rewind must be snapshot-based (full state save every few seconds), which needs every system's state to be serialisable. Decide early (see open-questions-3d.md). The visual: a short rewind effect (desaturate, scrub) rather than a cut.
