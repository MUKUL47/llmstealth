# Player movement and stances

Source: `game/packages/actions/src/move.ts`, `config.ts`, `face.ts`; `detection.json` `stance`; `game/packages/input/src/`; `game/packages/gameplay-base/src/mover.ts`, `collision.ts`. Rulings: DESIGN.md 2026-12-16 (crouch in, detection v2) and 2026-12-17 (fix round 1, actions round 2, player run speed, gameplay round 3: gaits 30 / 36 / 44).

## Gaits

| Gait | Speed | Posture | Footstep reach | Detection motion factor | Default input |
|---|---|---|---|---|---|
| crouch | 0.78 m/s | low | silent | x0.255 | C (toggle by default), pad left bumper or left stick press |
| sneak | 2.34 m/s | upright | 0.6 m | x0.70 | Alt or V, pad: stick half tilt |
| walk | 2.81 m/s | upright | 1.56 m (0.94 m on carpet) | x1.15 | default |
| run | 3.44 m/s | upright | 4 m; on hard floors always investigated | x1.6 | Shift, pad right bumper or trigger |

- Crouch wins over run and sneak. Crouch, run and sneak can each be hold or toggle (settings).
- Each gait has one job (critic round 3): crouch hides behind low cover, sneak closes on a walking guard (guard walk 1.875 m/s, sneak gains 0.47 m/s) quietly enough for a takedown, walk is the fast readable gait whose steps carry past takedown reach, run is speed with a cost (hard floors always draw a guard, and it breaks director orders).
- Crouch is drawn as a real smaller shape (0.59 of the standing area) and never reads brighter in the dark than standing.
- Run equals the guard chase speed (3.44 m/s): a spotted runner is never faster than a chase. If guard run speed changes, player run changes with it.
- Analog sticks: speed follows tilt; a light tilt sneaks.
- Dragging a body caps speed at 0.94 m/s whatever the gait.

## Body

- Player collision: disc of radius 0.35 m. NPCs: 0.3 m. Characters collide as discs (sum of radii) in movement only.
- Facing: a whole-degree heading. Keyboard and mouse: facing follows the cursor; after 1 s without mouse motion it follows movement. Pad: right stick aims.
- "Walk to cursor" (steer): Space or right mouse button.
- Walls are thin bands (0.125 m) on grid lines; doors are 0.875 m clear; corridors at least 1 m physically, 2 m by level standard.

## Determinism

The simulation runs at 20 ticks a second with integer maths and a seeded RNG. The same seed and inputs replay exactly (rewind, replays, bots and the planned "store the winning run" verification depend on it).

## 3D translation

| 2D concept | 3D version |
|---|---|
| 8 key directions, top-down | Camera-relative analog movement. The first-person test showed 8-direction movement dithers off-axis; true analog needs the sim to take a heading plus speed, not key directions. |
| Disc collision 0.35 m | Capsule radius 0.35 m, standing height about 1.75 m, crouched about 1.0 m (see the cover problem in detection.md). |
| Speeds in m/s with 1 tile = 1 m | Walk 2.8 m/s is brisk for a human body in 3D; expect to either scale the world (1 tile = 1.2 to 1.3 m) or slow all speeds by the same factor. Keep the ratios: run = guard chase, sneak just above guard walk, crouch about a third of walk. |
| Crouch toggle | Same. First person needs a camera height blend (about 0.25 s). |
| Steer to cursor | Third person: optional click-to-move. First person: drop it. |
| Facing by cursor | Third person: character faces movement, camera aims. First person: facing is the camera. |
| Integer 20 Hz sim | Keep if replays, rewind and ghost races are wanted; most 3D engines run float physics, so the stealth sim should stay a separate deterministic layer that the 3D view reads. |
