# Rewind, caught replay and checkpoints

Source: `game/packages/headless/src/rewind.ts` (calmTick, REWIND_CHARGES_NORMAL), `game/packages/headless/src/checkpoint.ts`, `game/apps/web/src/demo.ts` (rewinder, ghost star), `game/packages/shell/src/screens/settings.ts` (assists). Rulings: DESIGN.md "Rewind" and owner critic-round-1 call 3, "Round 3 gameplay", "Gameplay round 3", "UX round 3", "Integration round 3" (2026-12-17); bible section 3c (checkpoints).

## Rewind rule

When caught, the player can rewind instead of restarting. Since critic round 3 the rewind goes back to the last calm moment, not a fixed 10 s, so it never drops the player mid-chase.

- Target: find the chase, search or detain that ended in the catch; walk back from its start through any notice, spot, hide_seen or disguise_blown that came less than 10 s before the previous sign; land 2 s before the first sign. If the log can't explain the catch, fall back to 10 s.
- The caught card says "Back to the last quiet moment (N s ago, M left)".

| Difficulty | Charges | Stars |
|---|---|---|
| Easy | unlimited | kept |
| Normal | 3 per run | any rewind loses the ghost star, unless the "rewinds keep stars" assist is on |
| Hard | none: caught means restart | |

Keys: Backspace on the caught card (pad: right face button since UX round 3); Enter restarts.

## How it works

Rewind replays the command log deterministically, not world snapshots (several systems keep per-world state outside the entity store, so snapshots would silently lose it). A second copy of the run trails live play by 15 s and is fed the same command log each frame; a rewind steps that copy forward to the target tick and swaps it in (a target older than the trail restarts a copy from the start). The audio engine keeps running, plays a rewind cue and seeds music tension from the replayed guards.

## Caught replay (UX round 3)

The caught card first replays the catch: frames recorded as drawn are played back (not a re-simulation; the rewinder is untouched). Then the line and tip: who caught you and how; after a chase over 2 s: "He never lost sight of you." with a line-of-sight tip.

## Assists (UX round 3)

Save settings, offered without judgement: detection speed 50-150%, game speed 70-100%, rewinds keep stars. Any assist stamps the receipt "assisted". Detection is scaled once at the start; at 100% the sim gets the unchanged config, so unassisted runs stay deterministic.

## Checkpoints (owner, bible 3c)

- A mission whose par is over 6 minutes saves on the player's first entry to each zone tagged `safeRoom`; a catch restarts from the last one, and the run's record so far is kept.
- The bible plans 1 checkpoint for missions over 6 minutes, 2 for 10 minutes or more, in rooms its beat sheets mark Safe.
- Hard has none. P, c1-l1, c1-l2 and c2-l1 have none. No built level uses it yet (engine hook only).
- Restoring is the same exact replay to the checkpoint tick.

## 3D translation

Needs a deterministic simulation layer (integer, fixed tick, seeded) under the 3D view. If the 3D game uses its engine's float physics for gameplay, deterministic replay breaks; then rewind and checkpoints must be snapshot-based (full state save every few seconds), which needs every system's state to be serialisable. The "last calm moment" rule only needs the event log, so it works with either. The caught replay is a recording of rendered frames (or of camera and entity transforms), which 3D can do as a short replay camera. Decide early (see open-questions-3d.md). Visual: a short rewind effect (desaturate, scrub) rather than a cut.
