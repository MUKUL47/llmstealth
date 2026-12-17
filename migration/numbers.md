# Numbers: every tuned value

Conversion used everywhere in migration/: 1 tile = 1 m = 256 engine units; 1 tick = 0.05 s (20 ticks a second); speed in units per tick x 0.078 = m/s. Meter values are percent of full. Sources are paths in the repo; re-sync from them.

Note for 3D: with 1 tile = 1 m the walk speed (2.8 m/s) is brisk for a human body. A 3D build should either scale the world (about 1.2-1.3 m per tile) or scale all speeds down by one factor, keeping every ratio below.

## Movement (`game/packages/actions/src/config.ts`, `detection.json` stance, `npc/src/spec.ts`, `combat/src/config.ts`)

| Value | Number |
|---|---|
| Player crouch | 0.78 m/s |
| Player sneak | 2.34 m/s (30 units/tick) |
| Player walk | 2.81 m/s (36 units/tick; was 2.42 before critic round 3) |
| Player run | 3.44 m/s (44 units/tick, equals guard chase) |
| Drag a body | 0.94 m/s |
| Guard walk / cautious / run | 1.875 / 0.94 / 3.44 m/s |
| Civilian walk / run | 1.56 / 3.125 m/s |
| Drone | 2.19 m/s |
| Player radius / NPC radius / drone footprint | 0.35 m / 0.30 m / 0.70 m across |
| Turn rates (art motion) | player up to 720 deg/s, NPC 220 deg/s, head 320 deg/s, head max 70 deg from body |

## Detection (`content/design/detection.json`)

| Value | Number |
|---|---|
| Minimum time to spotted (`minTicksToSpot`, the meter's fastest possible fill) | 0.6 s |
| Stage thresholds | curious > 0, suspicious 33.3%, alerting 66.7%, spotted 100% |
| Light: range floor / fill at dark / bands | 30% / x0.25 / DARK < 0.15, DIM < 0.4 |
| Close-range factor | contact x3.0, 1 m x2.6, 2 m x2.2, 3 m x0.65, 4 m x0 |
| Range factor | x1.0 to 30% of reach, x0.25 at the edge |
| Motion factor (guards) | 0-0.78 m/s x0.255, sneak 2.34 x0.70, walk 2.81 x1.15, run 3.44 x1.6 |
| Motion factor (cameras) | still x0.15, sneak 2.34 x0.65, walk 2.81 x1.0, run 3.44 x1.5 |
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

| Source | Reach | Level |
|---|---|---|
| step crouch / sneak / walk / run | 0 / 0.6 m / 1.56 m / 4 m | 0 / 8 / 10 / 33 |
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

base 1000; ghost 1000 (also needs no reflex takedown); non-lethal 800; time up to 800 (zero at 2x par, only on runs with no spot); no alarm 600; optional 200 each; body found -100 (max 3); spot -50 (max 4); alarm -150 (max 3); civilian harmed -300 (max 3); civilian killed -300 more (max 3). Difficulty x0.8 / x1.0 / x1.25. Par = median ghost bot win x 1.2 (prologue 130 s, c1-l1 35 s, c1-l2 110 s, c1-l3 370 s from a 306 s median; soak 2026-12-17). Par is hidden until the level is cleared once.

Assists (save settings): detection speed 50 / 75 / 100 / 125 / 150%, game speed 70 / 80 / 90 / 100%, rewinds keep stars; any of them stamps the receipt "assisted".

## Rewind and checkpoints (`headless/src/rewind.ts`, `checkpoint.ts`)

Rewind lands 2 s before the first sign of the incident that led to the catch (signs chained back while under 10 s apart); 10 s when the log can't explain the catch. Charges: easy unlimited, normal 3, hard 0. Trailing replay 15 s behind live. Checkpoints: missions with par over 360 s save on first entry to each safe room; none on hard. c1-l3 (par 370 s) is the first level that has one (the stack aisles).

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
| Camera | 12 m of height on screen; lean up to 2 m; idle zoom 0.9 after 1.5 s |
| Last-seen ghost fade | 20 s |
| Figures (art round 3) | about 0.5 m across drawn (collision unchanged: player 0.7 m, NPC 0.6 m); crouch 0.59 of the standing area |
| Hard mode | no noise rings, no last-seen ghosts or LAST SEEN marks |
| Objective hold (Dead Hours access log; Records Vault ledger) | 1.5 s |
| Override console hold (c1-l3, E5) | 4 s |
| Peek reveal | 3 m around the door, 2 s |

## Facility clock (`game/tools/maps/c1-l3.design.json` clock, `world-rules/src/clock.ts`)

| Value | Number |
|---|---|
| Default rate | 1200 ticks per facility minute (real time) |
| c1-l3 rate | 400 ticks per facility minute (3x: 1 facility minute = 20 s) |
| c1-l3 window | 03:50 start, 04:10 van (6:40 real) |
| c1-l3 roll call | 03:51:30, then every 3 facility minutes (60 s real) until 04:09:30 |
| c1-l3 steps | shift 03:55; Sable at the vault 03:59:30 (10 s); lock 04:00 (tick 4000); Sable signs 04:00:06 (13 s); Lowell to the desk 04:00:15; cab 04:05; van warn 04:09:30, van 04:10 (tick 8000) |
| c1-l3 dock shutter | 30 facility seconds (10 s real) after the first guard_missing |
| HUD | shows the next 2 labelled steps; default warning lead 10 s real |
| Clock visuals (`tokens.fx.clock`) | vault swing 1.6 s, shutter roll 0.9 s, van leave 4 s |

## Soak (40 runs, Normal, 2026-12-17)

| Level | Ghost / normal / reckless | Test band (10 seeds) |
|---|---|---|
| prologue (harbour-4b) | 67.5 / 7.5 / 0 | |
| c1-l1 | 100 / 100 / 100 | ghost and normal 80-100, reckless exempt |
| c1-l2 | 72.5 / 37.5 / 2.5 | 50-85 / 15-50 / 0-10 |
| c1-l3 | 60 / 30 / 10 (aim 60-75 / 25-40 / under 8) | 50-90 / 15-50 / 0-10 |

## Audio (`content/audio/sounds.json`)

Buses: ambience -14, music -16, foley -6, sfx -6, stinger -10, ui -10, voice -1, self -12 dB; master +12 dB makeup into a limiter (-3 dB threshold, ratio 20). Spatial: reference 1.5 m, silent past 14 m, full pan at 8 m; guard steps to 9 m. Occlusion lowpass: closed door 2 kHz, wall 1.2 kHz, two walls 500 Hz, -6 dB per wall; reverb send after distance, wall filter and pan. Stingers: each step up the ladder cuts the lower one; 1.5 s gap only for repeats or steps down; same stage not within 6 s; `spotted` never gated; under 0.7 s. Startle when the guard was calm within 1.5 s. Every recipe keeps at least 30% of its energy above 250 Hz. Listen stance: still 1 s, ambience -6 dB, music -3 dB, guard sounds +6 dB. Approach cue (off by default): unseen guard closing at 0.3 m/s or faster within 6 m. Tension rise 0.7/s, fall 0.06/s. Chatter: first line 8-12 s in earshot, then every 15-25 s, up to 9 m, muffled beyond 5 m; a calm line never repeats within 5 minutes (silence instead). Idle sounds every 5-12 s.
