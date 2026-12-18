# Player movement and stances

Source: `game/packages/actions/src/move.ts`, `config.ts`, `face.ts`; `detection.json` `stance`; `game/packages/input/src/`; `game/packages/gameplay-base/src/mover.ts`, `collision.ts`. Rulings: DESIGN.md 2026-12-16 (crouch in, detection v2) and 2026-12-17 (fix round 1, actions round 2, player run speed, gameplay round 3: gaits 30 / 36 / 44; "Speed set B chosen", 2026-12-17; "Speed set B applied", "Loop 1 fixer A", "Loop 2 sim fix", "Loop 2 fixer C", 2026-12-18); `team/handoff/speed-set-b-retune.md` (§10 for the chase), `loop1-fixA.md`, `loop2-fixC.md`; `game/apps/web/src/facing-rule.ts`, `iso/click-path.ts`, `iso/route-danger.ts`; `npc/src/spec.ts`.

## Gaits

**Speed set B (owner, 2026-12-17: "go with recommendation"; applied 2026-12-18).** In 3D, walk and run must read apart at game zoom (walk 2.81 m/s was brisk for a human body), so the world stays at 1 m per tile and the speeds come down instead (the 1.2-1.3 m per tile option is dropped). The sim needs whole units per tick, so set B supersedes the owner's first ask of 1.75 m/s (DESIGN.md "Player walk speed set to 1.75 m/s"; 22 u/t is the nearest whole value). The player and guard speeds below are in the code; the hearing stance bands moved with them (reaches unchanged), the sight-by-motion table was scaled so fill per tile travelled is unchanged, and every built level was re-soaked (numbers.md "Soak").

| Gait | Speed (set B) | Was (gameplay round 3) | Posture | Footstep reach | Detection motion factor (guards) | Default input |
|---|---|---|---|---|---|---|
| crouch | 0.78 m/s (10 u/t) | 0.78 | low | silent | x0.255 | C (toggle by default), pad left bumper or left stick press |
| sneak | 1.41 m/s (18 u/t) | 2.34 | upright | 0.6 m | x0.42 (was x0.70 at 2.34) | Alt or V, pad: stick half tilt |
| walk | 1.72 m/s (22 u/t) | 2.81 | upright | 1.56 m; never under 1.25 m (take-down reach) on any floor since loop 2, so carpet 1.25 m (was 0.94) | x0.703 (was x1.15 at 2.81) | default |
| run | 3.44 m/s (44 u/t, unchanged; now 2x walk) | 3.44 | upright | 4 m; on hard floors always investigated | x1.6 | Shift, pad right bumper or trigger |

Guards under set B: patrol walk 0.94 m/s (12 u/t, was 1.875), cautious 0.47 m/s (6 u/t, was 0.94); hurried orders run at 3.44 m/s. **Chase (loop 2, 2026-12-18): 3.12 m/s (40 u/t), 91% of the player run**; the chase state and the close-range lunge use it.

Rules set B keeps (asserted by tests): crouch < sneak < walk < run; sneak at least guard walk + 6 u/t (the stalk into takedown reach closes, 0.47 m/s gain); crouch under guard walk; walk clearly above sneak (critic G3-5); chase a little under the player run (loop 2; the old "run equals guard chase" rule is superseded).

- Crouch wins over run and sneak. Crouch, run and sneak can each be hold or toggle (settings).
- Each gait has one job (critic round 3): crouch hides behind low cover, sneak closes on a walking guard (set B: guard walk 0.94 m/s, sneak gains 0.47 m/s) quietly enough for a takedown, walk is the fast readable gait whose steps carry past takedown reach, run is speed with a cost (hard floors always draw a guard, and it breaks director orders).
- Crouch is drawn as a real smaller shape (0.59 of the standing area) and never reads brighter in the dark than standing.
- **Chase and escape (loop 2, supersedes "run equals the guard chase speed" of 2026-12-17).** A spotted player who runs must have a real way out, so the chase runs at about 91% of the player run. Measured (open lit floor, guard facing the player): running on open floor gains about 0.3 m/s and loses the guard (`lost_track`) after 4.5-6.2 s, never caught; a dead end 4 m away still gives 2.25 s. A player who stands still after a spot at 2 m is caught in 0.85 s; that is not a speed problem (a grab wind-up with a tell is an open design call). Running keeps its cost: loud steps, investigated on hard floors, the fastest sight fill. If speeds are scaled, keep chase at about 0.9x player run.
- Analog sticks: speed follows tilt; a light tilt sneaks.
- Dragging a body caps speed at 0.94 m/s whatever the gait (unchanged by set B).
- Crouch defaults to **toggle** in the shipped game since 3D fix round 1 (2026-12-18); old saves keep hold.

## Body

- Player collision: disc of radius 0.35 m. NPCs: 0.3 m. Characters collide as discs (sum of radii) in movement only.
- Facing: a whole-degree heading in the sim. **Facing rule (loop 1, 2026-12-18; web client only, the sim is untouched):**
  - Any move input (keys, stick, click route, steer) faces the travel direction. There are no strafe or backpedal clips, so facing the cursor while walking read as moving in reverse (measured: 1,567 ms with the body over 45 deg off travel; now 83 ms, one tick).
  - The mouse never sets facing. Standing still, the pad's right stick may.
  - The sim turn step for the player is 180 deg per tick (a snap, `TURN_STEP`); the view eases the body round (systems/animation-driver.md). Measured targets a rebuild must meet: key to visible facing within 5 deg in 200 ms or less for 180 deg (139 ms) and 120 ms or less for 90 deg (106 ms); a tap lands within 5 deg of its heading.
  - **Tap turn (loop 2, supersedes the loop 1 "a tap still moves 0.1 tiles"):** from a standstill, a move key that asks for a turn of 60 deg or more turns him first and holds the step back for 130 ms from key-down. Let go inside that window: a turn in place with the standing turn clip, no step and no stop clip (measured 0.000 tiles, lands at 0 deg error). Still held: he walks (a held 180 deg first moves at about 157 ms, target 150; owner call on feel). Turns under 60 deg, or while already moving, are never held.
  - **Turn snap (loop 2):** a heading change of 75 deg or more in one tick snaps in the view, as reversals already did, so a 90 deg tap reaches the animation driver whole and plays its turn clip.
  - Before loop 1: facing followed the cursor, and after 1 s without mouse motion it followed movement; the sim turned 24 deg per tick.
- "Walk to cursor" (steer): Space or right mouse button, **2D debug view only** since loop 2; in 3D the right mouse button stops a walk.
- **Click-to-move path rule (iso view, loop 1):** left-click orders a walk along an A* path on the sim's own walk rules (blocks, tile solids, edge walls, closed doors, angled walls, no corner cutting); character discs are ignored because they move. (Loop 1 sent an unreachable click to the nearest reachable tile; loop 2 replaced that with the fallback rule below.) The path is string-pulled with a body-wide line check, route ends are pulled off closed tile sides by the body radius (0.36), and a bend is taken early only when the line to the next point is clear for the body. A stall (under 0.3 tiles of progress in 1.2 s) ends the order with the cross. Double-click runs. The order is cancelled by a move key, steering, Q, arrival or a stall. It only sends the same move commands as the keys, so determinism is untouched.
- **Click-to-move danger and fallback (loop 2, 2026-12-18):**
  - **Danger-weighted A*.** Each tile's step cost is multiplied: x20 for a watcher's own tile and the 8 round it (NPCs with a body; cameras have none), x10 for tiles inside a watcher's cone that the sim's sight step actually reaches, x1.5 for lit tiles (average light at or above the meter's dim-band edge, 0.4); the highest multiplier on a tile wins, open dark floor is x1. Watchers are only the active observers on the player's floor that he can see right now, plus cameras (option B: the route never uses what the player can't know). A* steps cost 10 straight, 14 diagonal. String-pulling may not take a shortcut that crosses dearer tiles than the tile path it replaces (a pulled string would cut back through a cone). Danger costs only steer the route; the walk itself sends the same move commands as keys.
  - **Re-plan and body check.** On an order's first tick and then every 0.5 s (10 ticks) the walk checks the rest of its path: if it now crosses a cone or a body ring (cost x10 or more) it re-plans from where he is; and if the next 1.2 tiles pass within 1 tile of a body (and the click itself was not next to that NPC, which is the player's own call) the walk stops with the note "Guard in the way" (re-clicking used to walk him a step closer each time).
  - **Fallback.** Click reached: walk there (end point held off closed tile sides). Not reached: (1) a closed door on the way makes the door the end; (2) else the searched tile nearest the click stands in, only if it is within 2 tiles of the click and its path is at most max(1.5x the straight line, straight + 1 tile); (3) else no route: he does not move and the cross shows. An amber "near" ring marks a partial route.
  - **Door vs detour.** A closed door is the target (stop against it, as close as the body allows) when there is no open way, or when the open way round is over 8 tiles **and** over 2.5x the way through the door. The stop shows the lock tag ("Locked: opens 03:55" when the facility clock opens it).
  - **Pick.** A click on a wall or prop top resolves to the open floor in front of it, toward the camera, so floor the prop hides on screen is reached round it.
  - **Objective arrow** follows the same weighted route's exit from the screen and is labelled with the route length.
- Walls are thin bands (0.125 m) on grid lines; doors are 0.875 m clear; corridors at least 1 m physically, 2 m by level standard.

## Determinism

The simulation runs at 20 ticks a second with integer maths and a seeded RNG. The same seed and inputs replay exactly (rewind, replays, bots and the planned "store the winning run" verification depend on it).

## 3D translation

| 2D concept | 3D version |
|---|---|
| 8 key directions, top-down | Camera-relative analog movement. The first-person test showed 8-direction movement dithers off-axis; true analog needs the sim to take a heading plus speed, not key directions. |
| Disc collision 0.35 m | Capsule radius 0.35 m, standing height about 1.75 m, crouched about 1.0 m (see the cover problem in detection.md). |
| Speeds in m/s with 1 tile = 1 m | Decided: speed set B (above). The world stays 1 m per tile; walk is 1.72 m/s. The forge re-authored every gait at the set B speeds for the 1.70 m characters (rates about 1.0). Keep the ratios: run = 2x walk, guard chase about 0.9x run (loop 2), sneak at least guard walk + 0.47 m/s. |
| Crouch toggle | Same. First person needs a camera height blend (about 0.25 s). |
| Steer to cursor | Iso and third person: click-to-move on the A* rule above. First person: drop it. |
| Facing by cursor | Superseded in the iso game: the body faces travel and the mouse never sets facing (above). Third person: same, camera aims. First person: facing is the camera. |
| Integer 20 Hz sim | Keep if replays, rewind and ghost races are wanted; most 3D engines run float physics, so the stealth sim should stay a separate deterministic layer that the 3D view reads. |
