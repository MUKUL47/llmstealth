# Numbers: every tuned value

Conversion used everywhere in migration/: 1 tile = 1 m = 256 engine units; 1 tick = 0.05 s (20 ticks a second); speed in units per tick x 0.078 = m/s. Meter values are percent of full. Sources are paths in the repo; re-sync from them.

Note for 3D: decided 2026-12-17 (speed set B): the world stays 1 m per tile and the speeds come down (systems/movement-stances.md). Applied 2026-12-18 with the sight-by-motion table scaled to match and every built level re-soaked (`team/handoff/speed-set-b-retune.md` §1, §8, §9).

## Movement (`game/packages/actions/src/config.ts`, `detection.json` stance, `npc/src/spec.ts`, `combat/src/config.ts`)

| Value | Number |
|---|---|
| Player crouch | 0.78 m/s (10 units/tick) |
| Player sneak | 1.41 m/s (18 units/tick; set B, was 2.34) |
| Player walk | 1.72 m/s (22 units/tick; set B, was 2.81, and 2.42 before critic round 3) |
| Player run | 3.44 m/s (44 units/tick; 2x walk; since loop 2 about 10% faster than the guard chase) |
| Drag a body | 0.94 m/s (12 u/t; unchanged by set B) |
| Guard walk / cautious / run | 0.94 / 0.47 / 3.44 m/s (set B, was 1.875 / 0.94 / 3.44); run is used by hurried orders only |
| Guard chase (`GUARD_SPEC.chaseSpeed`, loop 2) | 3.12 m/s (40 u/t, 91% of the player run; was the run 44). Used by the chase state and the close-range lunge |
| Chase escape (measured, open lit floor, loop 2) | spotted at 2 m and standing: caught in 0.85 s (3 m: 1.2 s). Running into a dead end 4 m away: 2.25 s (from 3 m: 2.6 s; 8 m dead end: 3.65 s). Running on open floor: the gap grows about 0.3 m/s, `lost_track` after 6.2 s (from 2 m) or 4.5 s (from 3 m), never caught |
| Civilian walk / run | 1.56 / 3.125 m/s (20 / 40 u/t; unchanged by set B, so a civilian walks a little under the player) |
| Drone | 2.19 m/s |
| Player radius / NPC radius / drone footprint | 0.35 m / 0.30 m / 0.70 m across |
| Turn rates (art motion, 2D) | player up to 720 deg/s, NPC 220 deg/s, head 320 deg/s, head max 70 deg from body |
| Player sim turn step (web client, `facing-rule.ts` TURN_STEP) | 180 deg per tick: a snap; the view eases the body (loop 1; was 24 deg per tick) |
| Player visual turn (3D) | 1,440 deg/s with an exponential close over the last 15 deg; measured key to facing within 5 deg: 180 deg in 139 ms, 90 deg in 106 ms (targets 200 / 120 ms) |
| Guard and civilian visual turn (3D) | body facing eased at up to 120 deg/s, 180 deg/s alerted or for run and cautious gaits (forge manifest); turn clips from 90 deg at a standstill (systems/animation-driver.md) |

## Detection (`content/design/detection.json`)

| Value | Number |
|---|---|
| Minimum time to spotted (`minTicksToSpot`, the meter's fastest possible fill) | 0.6 s |
| Stage thresholds | curious > 0, suspicious 33.3%, alerting 66.7%, spotted 100% |
| Light: range floor / fill at dark / bands | 30% / x0.25 / DARK < 0.15, DIM < 0.4 |
| Close-range factor | contact x3.0, 1 m x2.6, 2 m x2.2, 3 m x0.65, 4 m x0 |
| Range factor | x1.0 to 30% of reach, x0.25 at the edge |
| Motion factor (guards) | 0-0.78 m/s x0.255, sneak 1.41 x0.42, walk 1.72 x0.703, run 3.44 x1.6 (set B: `[18, 420], [22, 703]`, was sneak 2.34 x0.70, walk 2.81 x1.15) |
| Motion factor (cameras) | still x0.15, sneak 1.41 x0.39, walk 1.72 x0.611, run 3.44 x1.5 (set B, was x0.65 / x1.0) |
| Why the motion factors moved | Scaled by new speed / old speed, so sight fill **per tile travelled** is unchanged; moving only the speed keys made a 3-tile sneak across a lit cone end spotted (`speed-set-b-retune.md` §1) |
| Low-prop cover speed cap (`lowPropMaxSpeed`) | 22 u/t (walk) |
| Slow gait max fill per metre vs walk | 85% |
| Cover by clear rays (1/2/3) | x0.45 / x0.75 / x1.0 |
| Low-prop cover | x0.7 within 1.5 m, not running |
| Vigilance | 0.7 + 0.006 x trait |
| Awareness | calm 1.0, wary 1.5, searching 2.0 |
| Difficulty fill | easy 0.75, normal 1.0, hard 1.3 |
| Spot merge | 5 s |
| Sight-grace catch (off switch) | easy 3 s, normal 1.5 s, hard 0; sight gap resets after 0.5 s |
| Reaction beat on every spot (the guard's freeze after a spot; a different thing from the 0.6 s minimum fill) | 0.4 s; no catch during it |

| Observer | Range | Half-angle | Ref. fill | Angle edge | Hold | Drain | Lose track | After lose track | Disguise near |
|---|---|---|---|---|---|---|---|---|---|
| guard | 6 m | 31 deg | 0.6 s | 0.4 | 2 s | 35%/s | 1 s | 66.7% | x0.13 within 2 m |
| captain | 6.5 m | 34 deg | 0.52 s | 0.45 | 3 s | 25%/s | 1.5 s | 66.7% | x0.3 within 4 m |
| camera | 7.5 m | 23 deg | 0.67 s | 0.7 | 0.5 s | 50%/s | 2 s | 33.3% | 0 |
| drone | 5 m | 40 deg | 0.55 s | 0.6 | 1 s | 40%/s | 3 s | 66.7% | 0 |
| civilian | 5 m | 51 deg | 0.9 s | 0.4 | 1.5 s | 50%/s | 2 s | 0 | 0 |

## Hearing (`detection.json` hearing)

Reaches and levels are unchanged by set B (loop 2 added only the walk's reach floor); only the stance bands that class a step moved with the speeds (sneak 18, walk 22 u/t in `detection.json` `stance`, and the fallback bands in `senses/src/hearing.ts`).

| Source | Reach | Level |
|---|---|---|
| step crouch / sneak / walk / run | 0 / 0.6 m / 1.56 m / 4 m | 0 / 8 / 10 / 33 |
| walk step reach floor (`minRadius`, loop 2) | 1.25 m (the take-down reach) after the surface factor, on every floor | |
| walk step reach by floor (loop 2) | carpet 1.25 m (was 0.94), tile 1.56 m, raised and metal 2.19 m | |
| sneak step reach by floor | at most 0.84 m (raised, metal): always under take-down reach | |
| stride crouch / sneak / walk / run | 1.25 / 1.25 / 0.75 / 1.0 m | |
| door open / close | 2.5 / 3 m | 15 / 20 |
| subdue / kill | 1.5 / 2 m | 20 / 30 |
| body drop | 2 m | 25 |
| dart gun / pistol / alarm | 1.5 / 12 / 16 m | 15 / 100 / 100 |
| force a stuck door | 5 m | 10 |
| run step on a hard floor (surface factor 1.0 or more: tile, raised, metal) | as run | always investigated, however faint |

| Damping | Metres of reach lost |
|---|---|
| wall / block (per metre) / window / curtain / closed door / open door | 2 / 2 / 1 / 0.5 / 1.5 / 0.25 |

Listener factor: guard and captain 1.0, civilian 0.8, drone 0.5, camera 0. Investigate threshold: guard 10, captain 8, drone 10, civilian 15. Faint sound: +0.4% meter per level, capped at suspicious. Surfaces: carpet x0.6, tile x1.0, raised x1.4, metal x1.4.

## Actions and combat (`actions/src/config.ts`, `combat/src/config.ts`)

| Value | Number |
|---|---|
| Interact default time | 0.3 s |
| Interact cones | front +-60 deg, wide +-100 deg; standing within 0.5 m always counts; door middle within 0.75 m |
| Peek | 2 s |
| Force stuck door | 3 s; progress kept on release, fading 1 tick per 4 ticks away |
| Takedown reach | 1.25 m |
| Takedown back arc | +-60 deg seen; whole back half unseen |
| Subdue / kill hold (behind) | 1.5 s / 2.5 s |
| Ambush subdue / kill (hiding spot or doorway) | 0.6 s / 1.0 s |
| Reflex subdue / kill (target in his 0.4 s reaction beat, any facing) | 0.6 s / 1.0 s; costs the ghost star and half an alarm step |
| Line check | takedown, drag pickup and hide-body need a clear line (no wall or closed door between) |
| Doorway ambush distances | attacker 0.875 m, target 1.5 m from the door middle |
| Drag: reach, pickup, drop, stow | 1.25 m, 0.5 s, 0.3 s, 1 s |
| KO wake | 90 s; dart 180 s |
| Pistol | range 12 m, lethal |
| Dart gun | range 8 m, KO 180 s |
| Item pickup reach | 1.25 m |

## Distractions (`content/design/distractions.json`, `distractions/src/config.ts`)

| Value | Number |
|---|---|
| Throw wind-up | 0.3 s |
| Throw range coin / can / bottle | 8 / 7 / 6 m |
| Flight time | 0.05 s per metre, 0.2-0.6 s |
| Stimulus life coin, can / bottle | 30 s / 60 s |
| Tamper recency | 60 s |
| Abuse window / drop | 60 s / -25% priority per repeat |
| Power cut fix delay | 25 s |
| Breaker B3 auto-restore (Dead Hours) | 30 s |
| Device timings | see systems/lures-distractions.md |

## NPC brain (`game/packages/npc/src/spec.ts`)

| Value | Number |
|---|---|
| curious / investigate / search / chase fallback / detain | 3 / 30 / 20 / 5 / 10 s |
| Approach: hold, stop distance, sweep | 1.5 s, 3 m, 2.5 s |
| Look-around | 2 s |
| Search radius / points | 4 m / 5 |
| Touch catch slack / bump slack | 6 cm / 2 cm |
| Repath / stuck | 0.25 s / 1 s |
| Door wait | 2 s |
| Fix dwell | 1 s |
| Notice open door or dark lights | 5 m |
| Body seen | 6 m, 31 deg |
| Radio reach (through walls) / meter floor given | 12 m / 33.4% |
| Memory detour | 8 s; moved item threshold 1 m |
| Coin pocket | look 3.5 s, within 1 m |
| Route jitter / start offset | +-30% / 0-2 s |
| Radio roll call every / jitter / stagger between guards / grace / under alert | 67.5 s +- 22.5 s (45-90 s) / guards called 2.5 s apart / 5 s / interval x0.5; off in levels whose facility clock has a roll_call step (c1-l3: every 60 s real) |
| Dark retreat (c1-l3 Lowell) | leaves a route whose lamp is off for his lit fallback route; returns when the lamp is on |
| Notice merge per observer / notices per half alarm step | 5 s / 2 |
| Door slam on a chaser: reach / hold | 2.5 m from the door / 1 s |
| Post leash (route data) | Kestle 3 m; only a device, light or fix errand moves him past it |
| Breaker fixer work reach | 2 m |
| Avoidance give way / overlap | 0.5 s / 2 s |
| Civilian report distance / flee limit / shaken | 1.5 m / 30 s / 20 s |
| Civilian body or takedown seen | 5 m, 51 deg |
| Operator confirm | 3 s |

## Alarm (`world-rules/src/components.ts`)

| Value | Number |
|---|---|
| Spots to raise a tier | 2 (merged within 5 s); a half step (2 notices or a reflex takedown) counts as one spot |
| Raises within one alert to lockdown | 2 |
| Alert / lockdown length | 60 s / 120 s |

## Director (`director/src/brakes.ts`, DESIGN.md)

| Value | Number |
|---|---|
| Shared cooldown | 15 s |
| Pending queue / max age | 3 / 30 s |
| Answer timeout | 5 s (15 s on the slow path) |
| Post / hold / cap | 60 s / 30 s / 90 s |
| Shortlist size | up to 4 plus hold |

## Scoring (`content/design/scoring.json`)

base 1000; ghost 1000 (also needs no reflex takedown); non-lethal 800; time up to 800 (zero at 2x par, only on runs with no spot); no alarm 600; optional 200 each; body found -100 (max 3); spot -50 (max 4); alarm -150 (max 3); civilian harmed -300 (max 3); civilian killed -300 more (max 3). Difficulty x0.8 / x1.0 / x1.25. Par = median ghost bot win x 1.2, rounded up to 5 s (set B: prologue 150 s, c1-l1 55 s, c1-l2 125 s from the lever median (open question README #12), c1-l3 340 s; see "Soak" below). Par is hidden until the level is cleared once.

Assists (save settings): detection speed 50 / 75 / 100 / 125 / 150%, game speed 70 / 80 / 90 / 100%, rewinds keep stars; any of them stamps the receipt "assisted".

## Rewind and checkpoints (`headless/src/rewind.ts`, `checkpoint.ts`)

Rewind lands 2 s before the first sign of the incident that led to the catch (signs chained back while under 10 s apart); 10 s when the log can't explain the catch. Charges: easy unlimited, normal 3, hard 0. Trailing replay 15 s behind live. Checkpoints: missions with par over 360 s save on first entry to each safe room; none on hard. c1-l3 (par 340 s at set B) has them forced on, not par-gated (critic round 4): a save at the 04:00 lock if hidden and unseen, and on entering the passage (sidecar `checkpoints`).

## Light and art scale (`packs/art/tokens.json`)

| Value | Number |
|---|---|
| Wall thickness / end extend | 0.125 m / 0.0625 m |
| Door clear width / leaf length | 0.875 m / 0.95 m |
| Corridor standard | 2 m (minimum 1 m) |
| Rooms | 5-14 m a side; a solid prop every 2-3 m along walk lines |
| Light falloff | 1.0 at the lamp, 0.5 at 45% radius, 0 at radius |
| Ceiling lamp radius (built maps) | 1.4-3.8 m |
| Light grid | 2 x 2 samples per metre |
| Glow | 0.2 global |
| Camera (2D debug view) | 12 m of height on screen; lean up to 2 m; idle zoom 0.9 after 1.5 s (never in 3D since loop 2) |
| Last-seen ghost fade | 20 s |
| Figures (art round 3) | about 0.5 m across drawn (collision unchanged: player 0.7 m, NPC 0.6 m); crouch 0.59 of the standing area |
| Hard mode | no noise rings, no last-seen ghosts or LAST SEEN marks |
| Objective hold (Dead Hours access log; Records Vault ledger) | 1.5 s |
| Override console hold (c1-l3, E5) | 4 s |
| Peek reveal | 3 m around the door, 2 s |

## 3D view (iso, web client; `game/apps/web/src/`, loop 1 and 3D fix rounds 1-4, 2026-12-18)

Rebuild targets; the three.js-only items are marked in 2d-to-3d.md "Built in the game: 3D fix rounds and loop 1".

| Value | Number |
|---|---|
| Camera elevation | 50 deg (`DEFAULT_ELEV_DEG`; was 35; the 1.1 m wall-cut trial dropped) |
| Follow camera | critically damped, 0.22 s smoothing; look-ahead 1.2 s of velocity capped at 2.5 tiles, smoothed 0.4 s; a jump over 6 tiles is a cut |
| Zoom | 0.7-2.6x (wheel) |
| Camera clamp | the floor point under each screen-edge midpoint stays over the map plus 0.75 tiles; the player is kept within 0.7 / 0.6 of the half view |
| Click-to-move | body half-width 0.36 tiles for route smoothing and end pull-off; stall = under 0.3 tiles of progress in 24 ticks (1.2 s); double-click (within 320 ms and 24 px) runs; "Can't reach" cross shows 1.4 s; ring pops 0.3 s |
| Spotted beat | 0.25 s real at 0.3x for the first third, then eased back; camera nudge 0.4 tiles; fires only on the first crossing into spotted, re-armed when that guard falls to curious or lower |
| Stage icons | "!" 0.85 m, "?" 0.6 m; a stage up pops to about 1.6x over 0.4 s |
| X-ray rim | only when a blocker 1.2 m or taller is between camera and body |
| Start hints (loop 1; replaced by the first-minute strip in loop 2) | Z, left-click and wheel for the first 60 s, each dropping once used |
| Outline | 2 CSS px (`round(2 x dpr)` device px), the role colour x0.65, no blur, no inner rim |
| Overlay budget | badges within 3 tiles (all with Tab), none within 0.8 tiles of the player; room names 0.36 m at alpha 0.26 (objective room 0.5; the player's own room hidden); one floating label |
| Night grade split | the meter's dark band, 150 permille of the sim light field; dark slate #2b3a57; lit-body warm key [1.12, 0.95, 0.72], minimum luminance 0.12, lit/dark hysteresis 0.012 |
| Blueprint (unseen rooms) | paper #161e2e, hatch #243149 one thin line per 0.9 m fading to 30% within about 1.2 tiles of seen floor; plan lines wall #7088b4, door #c9a462, prop #3d5175; room sight re-checked every 0.25 s or 0.5 tiles of movement |
| Crouch-safe hatch | the sim's low-prop rule sampled on a 0.125 m grid over each cone |
| Lamp stubs (loop 2) | 0.22 m disc (was 0.32) with a dark ring and a 0.24 m dark drop rod, hung at about 2.45 m (anchor centre about 0.12 m higher since the rod); anchor radius 0.11 m (was 0.16); lens #c89048 at emissive 0.55 (was #f0b860 at 1; lens linear luminance 0.54 -> 0.18); 132 triangles. Fade to about 25% over about 0.15 s where the stub's screen disc covers a character (game side, still open) |
| Lamp range (forge) | slant distance to the sim radius ring: hypot(radius, 2.4 m); intensity rescaled to keep the floor under the lamp as bright |
| Frame budget (780M, native 2160x1350, median of 3) | render target 11.5 ms; measured total yard 6.55 ms, desk 8.16 ms; set pass 5.03 / 6.33 ms (target 6); 0 frames over 25 ms; all 75 shader programs warmed at load in about 470 ms |
| Lit lamps per set pixel | 4 nearest, re-ranked after 1.5 tiles of movement (was 8) |
| Graphics tiers | low (render scale 1) and native (device ratio, default). No "medium" tier: it measured 9.39 ms against native 10.65 ms but caused the blur (settled 2026-12-18) |
| Follow camera at a stop (loop 2) | look-ahead held, follow smoothing 0.07 s; measured settle 217 ms / 41 px after a run stop, no reversal; at the clamp the camera moves only along the travel line (slide 204 -> 10 px) |
| Click routes (loop 2, `iso/route-danger.ts`, `iso/click-path.ts`) | tile cost x20 for a guard's body and the 1-tile ring round it, x10 for tiles in a cone he can see, x1.5 for lit tiles (light at or above 0.4); A* steps 10 straight, 14 diagonal; re-check every 0.5 s (10 ticks) and on the first tick: re-plan when the rest crosses cost x10 or more, stop when the next 1.2 tiles pass within 1 tile of a body; the objective arrow re-plans every 0.5 s |
| Click fallback (loop 2) | stand-in tile at most 2 tiles from the click and a path at most max(1.5x straight, straight + 1 tile); else no move |
| Door vs detour (loop 2) | stop at a closed door when the open way round is over 8 tiles and over 2.5x the way through the door |
| Tap turn (loop 2, `facing-rule.ts`) | from a standstill, a key asking for 60 deg or more holds the step 130 ms; released inside it = turn in place. Held reversal first moves at about 157 ms (target 150) |
| Turn snap and clips (loop 2) | heading changes of 75 deg or more in one tick snap; player turn clip only from 80 deg, at most 0.2 s; no stop clip after a move under 0.5 tile |
| Noise ring and near miss (loop 2) | ring per step at the sim reach, shown 0.7 s, up to 6 at once; near miss = a meter peak of 34% or more falling to 2% with no spot, cue shown 1.6 s |
| Bark gate (loop 2) | per guard: a bark within 3 s of his last passes only if it escalates (calm < wary < alert) |
| First-minute strip (loop 2) | static for 60 s: "Click move · Shift run · C crouch (toggle) · E use"; sneak hint only after the first SUSPICIOUS |
| Clock timeline (loop 2) | one row, 262 x 32 px |

## Facility clock (`game/tools/maps/c1-l3.design.json` clock, `world-rules/src/clock.ts`)

| Value | Number |
|---|---|
| Default rate | 1200 ticks per facility minute (real time) |
| c1-l3 rate | 400 ticks per facility minute (3x: 1 facility minute = 20 s) |
| c1-l3 window | 03:50 start, 04:10 van (6:40 real) |
| c1-l3 roll call | 03:52:15, then every 3 facility minutes (60 s real) until 04:09:30 |
| c1-l3 steps | shift 03:55 (Teague's nook check 20 s); passage check 03:58:15 (Teague, 43 s); Sable at the vault 03:59:30 (10 s); lock 04:00 (tick 4000, never held by an alert); Sable signs 04:00:08 (10 s, one of 3 seeded spots, held by an alert); Lowell to the desk 04:00:15; sign-out 04:00:45; cab 04:05; van warn 04:09:30, van 04:10 (tick 8000) |
| c1-l3 stair lock | 30 facility seconds (10 s real) after a guard_missing, a body_found, or an alert from spots or an NPC report (replaced the dock-shutter step in critic round 4) |
| c1-l3 patrol tuning (set B) | Sable's cage pause 150 ticks (7.5 s; was 19 s); Lowell's anteroom chair 20 s facing the corridor, 20 s facing the vault (was 30 / 10 s) |
| HUD | shows the next 2 labelled steps; default warning lead 10 s real |
| Clock visuals (`tokens.fx.clock`) | vault swing 1.6 s, shutter roll 0.9 s, van leave 4 s |

## Soak (40 runs, Normal, speed set B, 2026-12-18, after the loop 2 sim fix)

Source: the sidecars' `soak`, `par` and `band` blocks; `speed-set-b-retune.md` §8.1, §9.1 and §10.3-10.4 (chase 40 and the walk reach floor in).

| Level | Ghost / normal / reckless | Lever | Ghost median win | Par | Test band (10 seeds) | Bible aim |
|---|---|---|---|---|---|---|
| prologue (harbour-4b) | 70 / 45 / 0 (reckless was 2.5) | | 124.2 s | 150 s | ghost 30-90, reckless 0-40, normal "n/a: owner keeper" | reckless 0; ghost and normal owner keeper |
| c1-l1 (breather) | 100 / 100 / 100 (re-soaked at set B in loop 2) | | 42.65 s (was 26.15 at the old speeds) | 55 s (was 35) | ghost and normal 80-100, reckless "n/a: exempt" | exempt (breather) |
| c1-l2 | 82.5 / 17.5 / 2.5 (was 20 / 5; normal still under the bible aim) | 92.5 (103.8 s) | 109.45 s | 125 s (from the lever median x1.2) | 50-85 / 15-50 / 0-10 | 60-75 / 25-40 / 0-10 |
| c1-l3 | 75 / 25 / 5 (was 22.5 / 2.5; normal now inside the bible aim) | 27.5 (was 22.5 at 350.85 s) | 279.9 s | 340 s | 50-90 / 15-50 / 0-10 | 60-75 / 25-40 / under 8 |

- 1.2x ghost-time rule (test `ghost-time.test.ts`): each non-breather level's ghost median is at least 1.2x the previous non-breather's. Breathers are skipped by the chain, not counted as a link: a sidecar marks one with a written `"breather"` reason (c1-l1 has it; c2-l1 and c4-l1 will need it). The test also checks c1-l1 is marked and at least 2 non-breathers are chained. Chain now: c1-l2 109 s -> c1-l3 280 s (2.6x). Settled 2026-12-18 (README #14). The prologue opts out with `"ghostTimeRule": "n/a: ..."` in its sidecar (owner call 2026-12-18: a tutorial, slow by nature).
- c1-l3's difficulty lever is Sable's signing: one facility second either side of 04:00:08 swings ghost between 52.5% and 97.5%; with a single spot and 13 s, normal was 0%.

## Audio (`content/audio/sounds.json`)

Buses: ambience -14, music -16, foley -6, sfx -6, stinger -10, ui -10, voice -1, self -12 dB; master +12 dB makeup into a limiter (-3 dB threshold, ratio 20). Spatial: reference 1.5 m, silent past 14 m, full pan at 8 m; guard steps to 9 m. Occlusion lowpass: closed door 2 kHz, wall 1.2 kHz, two walls 500 Hz, -6 dB per wall; reverb send after distance, wall filter and pan. Stingers: each step up the ladder cuts the lower one; 1.5 s gap only for repeats or steps down; same stage not within 6 s; `spotted` never gated; under 0.7 s. Startle when the guard was calm within 1.5 s. Every recipe keeps at least 30% of its energy above 250 Hz. Listen stance: still 1 s, ambience -6 dB, music -3 dB, guard sounds +6 dB. Approach cue (off by default): unseen guard closing at 0.3 m/s or faster within 6 m. Tension rise 0.7/s, fall 0.06/s. Chatter: first line 8-12 s in earshot, then every 15-25 s, up to 9 m, muffled beyond 5 m; a calm line never repeats within 5 minutes (silence instead). Idle sounds every 5-12 s.
