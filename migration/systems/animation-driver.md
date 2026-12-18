# Animation driver (3D view)

Source: `team/handoff/3d-step2-anim.md` (3D step 2, 2026-12-17), `team/handoff/loop1-fixA.md` (loop 1 fixer A, 2026-12-18), DESIGN.md "3D step 2 done", "Loop 1 fixer A", `forge/DECISIONS.md` (character and locomotion fixer round 4, walk mode, loco polish). Built in `game/apps/web/src/iso/anim-driver.ts` (a pure module with 13 tests); the rules below are what a rebuild must reproduce, whatever the engine.

## Principle

The sim owns where every body stands and which way it faces. The view only picks a clip, its time, rate and fades from the sim state each frame. Root motion is stripped from every clip, so the sim never depends on animation. Clip tables (gaits, stops, turn clips, turn rates, idles, clip durations, loop flags, events) come from the forge manifest, not from code.

## Inputs per character per frame

- Position (interpolated) and sim facing.
- Flags from the sim view: crouched (crouch or hidden-crouch), down (knocked out or dead), alerted, searching (suspicious), carrying (any entity has this one as carrier), caught, hidden.
- Takedown hold progress: a hold of at least 0.7 counts as a strike (an estimate; it should start the strike's impact 0.3 s before the hold ends, which needs the hold length in the view).
- Speed is measured from the interpolated position over real time, not the render frame's clamped delta. Holding still for 0.05 s snaps speed to 0.

## Rules

| Rule | Behaviour |
|---|---|
| Gait choice | **Player (loop 1):** the gait comes from the sim's own gait (`ActorAction.mode`) and the held move intent, not from speed; speed only sets the clip rate. With a move intent held, a still spell under 0.3 s (a hit-stop) keeps the gait. This removed a 400 ms `sneak_fast` blip on every start. **NPCs:** the role's gait nearest the measured speed, with 0.1 m/s hysteresis. Player: sneak, walk, run; crouched uses crouch; carrying uses drag. Guard: cautious, walk, run. Civilian: walk, run. |
| Playback rate | speed / gait speed x the table rate, clamped 0.25-2.5. A gait change keeps the normalised phase and cross-fades over 0.25 s. |
| Stop clip | On a halt from at least 0.6x the gait speed, play the L or R stop of the heel strike nearest the current frame, at once, with a 0.1 s fade (the sim has already stopped, so it does not wait for the strike). Player: stop clips play at a rate that fits 0.4 s; a stop from a run plays `run_stop` (measured 416 ms including the fade). **Loop 2:** no player stop clip after a move under 0.5 tile (`stopMinTiles`), so a tap never plays one. |
| Turn clip | A facing change of at least 90 deg from a standstill (`turnClipMinDeg`, default 90; **player 80 deg since loop 2**); for the player the clip is sped up to fit 0.2 s (`turnClipMaxS`; 0.35 s before loop 2), standing only (not crouched or carrying). Bands: up to 112 deg plays the 90 clip, up to 157 the 135, above that the 180, on the signed side (exactly 180 picks the left clip). 1.5x speed when alerted. While it plays the model holds its facing and the clip shows the turn; at the end the body takes the clip's yaw with no fade. Moving cuts it, keeping the share already turned. |
| Facing ease | **Player (loop 1):** 1,440 deg/s with an exponential close over the last 15 deg (`turnFacing`), on top of the client's 180 deg per tick sim snap (systems/movement-stances.md "Facing rule"). **NPCs:** eased to the sim facing at up to 120 deg/s, 180 deg/s when alerted, or the gait's own turn rate (run and cautious: 180); slows over the last few degrees. NPC sim turns are their own (brain), so cones are unchanged. |
| One-shots (by priority) | down (knocked down, then lying idle); caught (holds its last frame); hide in/out, stun, body pick-up/drop; strike (fires `impact`), use high (fires `use`); peek in / hold / out; crouch in/out from a standstill only. Each returns to the right loop; clip events fire exactly once. |
| Loops | role idle with its overlays; crouch idle; listen; the drag pose held at rate 0 while carrying and still; peek hold. The player's standing idle is `idle`. |
| Overlays | Role overlays (torch, belt, strap) own their masked bones; the base clip runs without those bones. |
| Roles | Captains use the guard body; VIPs and operators use the civilian body; drones keep a stand-in. |
| Fading | Each instance has its own material copies so it can fade alone. |

## Feel targets measured on the owner's GPU (loop 1, 2026-12-18)

Owner's verdict before loop 1: "characters take forever to rotate and turn"; movement "absolutely garbage". A rebuild must meet these (`loop1-fixA.md`, real 780M, recordings not stills):

| Measure | Before | After | Target |
|---|---|---|---|
| 180 deg held: key to facing within 5 deg | 1,581 ms | 139 ms | 200 ms or less |
| 90 deg held | 731 ms | 106 ms | 120 ms or less |
| Moving with the body over 45 deg off travel | 1,083-1,567 ms | 83-117 ms | 100 ms or less per change |
| Tap 180 / 90 deg: final facing | 108 / 42 deg off | within 5 deg | within 5 deg |
| `sneak_fast` blip at walk start | about 400 ms | 0 frames | 0 |
| Stop from a run | `walk_player_stop` 750 ms | `run_stop`, 416 ms | `run_stop`, about 0.4 s |

## Thresholds still open

- **Turn clip threshold:** the forge contract says step from 45 deg; the game keeps 90 deg (`turnClipMinDeg`). With the fast player turn this mostly matters for guards.
- Crouched turns have no clip (the fast yaw only). Tap-to-turn without moving is built since loop 2: a 130 ms tap window holds the step and the standing turn clip plays (`turn_180` and `turn_90_R` measured, 0 deg error); heading changes of 75 deg or more in one tick snap so the clip sees the whole turn (systems/movement-stances.md "Tap turn").

## Known gaps (2026-12-17; updated 2026-12-18)

- Root travel is stripped, so stop clips slide the feet back 0.2-0.8 m over about 1 s; strike, hide and crouch steps play in place. Fix: in-place stop clips from the forge, or a sim-side deceleration.
- Hiding: the player leaves the view while hidden, so hide in/out never plays. The view must keep the player with a hide flag, the container and its socket.
- Peek (with side), listen, use high and stunned are not exposed by the view yet; only caught is wired.
- Fixed 2026-12-18 (3D fix round 1): the iso view drew the player twice.
- Profiling: not done; one mixer per character with 1-3 actions.

## Forge needs from this step

1. In-place (root-split) stop clips, or a stop distance the sim can use.
2. Crouch turns and crouch peeks.
3. A drag idle clip.
4. A standing player idle in the manifest's idle table (it lists `crouch_idle`).
5. Clip turn signs are the only source for turn yaw.

The player walk clip: the forge made `walk_player` at 2.0 m/s after the owner's walk-mode feedback; at speed set B it became the game's `player.walk` (first at rate 0.859, the `proposed` entry removed; that 0.86 figure is superseded, settled 2026-12-18). The scale fix (characters 1.70 m) then re-authored every gait at the set B speeds, all at a rate of about 1.0: player walk 1.719, sneak 1.406, run 3.4375, guard walk 0.9375, cautious 0.469, drag 0.9375, civilian walk 1.5625 m/s (the civilian jog stays 2.85 m/s at rate 1.096). Rule kept: every gait plays at a rate in 0.8-1.25, or the feet slide (`speed-set-b-retune.md` §2, `forge/DECISIONS.md` scale fix).
