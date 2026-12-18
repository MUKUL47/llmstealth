# Loop round 2: merged fix list

Scores: gameplay 4 (was 3), ux 4 (3), art 5 (4), perf 5 (4). Sources: loop2/{gameplay,ux,art,perf}.md.

## Fixer C: click-to-move, stealth feedback and controls (game). Runs first.
| # | Issue | Target | From |
|---|---|---|---|
| C1 | Click routes walk into guards (they count as open floor) | A* cost: guard tile and a 1-tile ring ×20, cone tiles ×10, lit tiles a small extra cost. Re-plan when a guard moves into the path. 0 contacts over the 5 free-play scripts | gameplay 1, ux 1 |
| C2 | The "nearest reachable" fallback walks 15+ tiles the wrong way (picked by straight-line distance) | Fallback only if ≤2 tiles from the click and its path is ≤1.5× the straight distance; otherwise don't move. Closed or locked doors are reachable targets that stop at the door with "Locked: opens 03:55" (use the clock or lock data) | gameplay 2, ux 2 |
| C3 | "Can't reach" shows on valid floor behind the van and on wall tops | Pick the floor under the cursor correctly (walls resolve to the floor in front of them); "Can't reach" only when nothing is reachable | ux 2 |
| C4 | No stealth feedback | A noise ring per step, sized by the hearing rule (hard floor vs carpet), faint; a near-miss cue when a guard's meter rises and falls without spotting | gameplay 4 |
| C5 | Camera drifts 0.8-2 s after a stop; 204 px sideways slide near the level edge | Settle ≤0.3 s after a stop; ease the clamp so it never slides more than about 40 px | gameplay, ux |
| C6 | A tap moves 0.25 tiles and plays the 416 ms stop clip; turn clips never play | A tap under about 150 ms from standstill = turn in place (no step, turn clip if ≥90°); no stop clip after a move under 0.5 tile | gameplay |
| C7 | Controls went up: 21 actions, 4 move methods; F1 says "Mouse aim and face" | Left click moves (double-click runs), WASD moves, Shift runs, C crouches; drop the extra move methods (right-mouse steer, Space move) or move them to an advanced section; sneak merges into crouch if the sim allows (if not, report); F1 matches the real bindings | ux 3 |
| C8 | Onboarding: the key strip leaves out click and run and rotates; the sneak hint fires at CURIOUS | A static first-minute strip: Click move · Shift run · C crouch · E use; the sneak hint only on the first SUSPICIOUS | ux 4 |
| C9 | The guard line contradicts itself ("Who's there? I can see you. I can't see you.") | One bark per stage transition, no contradicting lines in the same 3 s | ux 5 |
| C10 | The objective arrow points through Lowell's lit room; the locked passage shows only a lock icon | The arrow follows the A* route weighted like C1; the lock shows its open time | gameplay 3 |
| C11 | The prompt card offers "Subdue" on a chasing guard; captions on by default; the 2-row timeline | No Subdue on a chasing or spotting guard; captions off by default; the timeline on one row | ux |

## Fixer D: picture and performance (game). Runs after C.
| # | Issue | Target | From |
|---|---|---|---|
| D1 | Lamp stubs opaque over characters (B13 never built) | Fade the `lamp.stubs` ranges to about 25% over about 0.15 s where a stub's screen disc covers a character. If it still reads badly after the forge fix, hide the stubs | art 1 |
| D2 | Lit player camouflaged (1.15:1 on the pool); the outline (role colour ×0.65) is invisible | Outline in a lightened role colour (or a dark core plus a light edge), a warm rim when lit; lit player against pool ≥2:1 | art 2 |
| D3 | Cones look like hazard tape: thick black-orange edge, jagged far arcs | A thin single-colour rim, a smooth arc (≥48 segments, or analytic), a softer fill | art 3 |
| D4 | Pools muddy and octagonal | Amber held to 70% of the radius, then a soft edge; smooth circles (analytic or ≥32 segments) | art 5 |
| D5 | Body draws black on a lit pool edge; blueprint hatch reads as rain; labels stack on one guard | Fix the feet light sample; a calmer hatch (fewer, wider-spaced, lower-contrast lines, or a flat tint); a strict one-label-per-entity rule | art |
| D6 | About 105 MB of unused GPU memory (the old post chain built on set levels) | Build the post chain only for levels without a set | perf 3 |
| D7 | CPU-bound: draw submit 2.6-3.75 ms; the moon shadow re-submits about 155 static draws | Cache the static shadow map (re-render only when lights or dynamic casters change), and merge static set meshes where they aren't merged | perf 2 |
| D8 | look=0 also drops the early-out and lamp gate | Split the early-out and lamp gate from the look patch so the flags measure honestly | perf |
| D9 | Freezes: 46 frames over 25 ms in 540 s, cause unproven | Run with the probe off (a ?perf=0 path that skips timer queries) and a headed run with a trace, to find out whether the probe or headless pacing causes them; fix if game-caused | perf 1 |
| D10 | Desk set pass 6.33 ms | A per-tile lamp list | perf |

## Sim (packages): runs alongside C
| # | Issue | Target |
|---|---|---|
| S1 | Caught 0.8 s after a chase starts (chase = run speed) | Chase at about 90% of run; ≥1.5 s chase-to-catch window. Keep only if the soak bands hold on the prologue, c1-l2 and c1-l3 (main agent decision, owner delegated) |
| S2 | Carpet makes a walk silent inside the 1.25-tile take-down reach, against detection.json's own note | Resolve per the note (hearing reach ≥ take-down reach for a standing walk on any floor) |
| S3 | The ghost-time test counts c1-l1 (a breather) as a link | Skip breathers in the chain; re-soak c1-l1 at speed set B (decision #14) |

## Forge (running): forge/critique/loop2-art-fixes.md
Lamp stub lens darker amber and smaller; the player trim widened to about 4 cm and the hood darker; floor variation, wall-base band, decals.

## Later (map pass, not this loop)
c1-l3 fairness: the ramp opens face-on into Lowell's cone; the van slot is 5x2; 2-tile corridors; spawn at about (7,22).

## Notes for fixer D from the forge loop 2 fix (forge/critique/loop2-art-fixes.md)
- D2: the hoodie is pinned by the game's lit-body clamp. Set `charGain` 2.6 → about 1.6 and `charMinLum` 0.12 → about 0.06 (look.ts), so cloth darker than about 0.046 luminance stops being lifted to one value. Then verify lit player vs pool ≥2:1 (hood is now 1.62:1 vs the pool body).
- D11: floor detail vanishes in the dark grade (`0.7 + 0.6·sqrt(albedo)` lands every mark at 50-56 sRGB). Try `0.45 + 1.6·sqrt(al)` (same mean, contact band 24% darker, paint lines 35% lighter), keeping the two-value night read.
- D1: the stubs are now 0.22 m dark-ringed amber pendants on a rod; the anchor radius is 0.11 and the centre about 0.12 m higher. The fade is still owed.
