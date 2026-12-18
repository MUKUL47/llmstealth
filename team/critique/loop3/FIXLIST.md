# Loop round 3: merged fix list

Scores: gameplay 4 (round 2: 4), ux 4 (4), art 5 (5), perf 5 (5). Sources: loop3/{gameplay,ux,art,perf}.md, loop3-carryover.md, owner feedback.
Fix-check of round 2: gameplay 3 fixed / 8 partly / 2 failed / 1 not visible; ux 5/9/5/1; art 3/15/7/0; perf 7/5/9/0.

Order: fixer E (picture), then fixer F (feel), then fixer G (UX). One game iso agent at a time. The forge fixer and the sim fixer run alongside E.
Owner rule: the owner may have the game open on port 8830 (vite HMR). Before saving files under game/apps/web/src, check `ss -tn state established '( sport = :8830 )'`. If there are connections, batch the edits and save them together in one short burst, then note the time in the handoff, so the owner gets at most one hot reload.

## Fixer E: picture (game iso). Runs first.
| # | Issue | Target | From |
|---|---|---|---|
| E1 | **OWNER TOP.** Unseen rooms render as a void ("graphics gone"); 43-72% of frames are flat navy | The remembered plan: draw real floors, walls (cut to 1.0 m) and props unlit at albedo ×0.35, saturation 0.15, then 40% toward #26324d; the space outside the level darker, (12,15,24), so rooms and outside differ; plan lines 1.5 px × dpr #8aa2d6 at 55%; no guards, cones, pools or lamps there; the player's room always live. References: Invisible Inc, Monaco. The objective arrow target must read | art 1, ux 1, gameplay 5, owner |
| E2 | Player is a pure black cut-out in the dark (body ~0.1× floor); lit he is a flat brown silhouette | Dark body ≥0.55× local floor luminance with 2-3 cloth values kept; a 1 px cool rim on the moon side; lit: his real hood and trim colours show. Guards the same rule | art 2, ux 13, owner |
| E3 | Body draws black on a pool edge (the D5a feet sample never shipped) | One torso sample for both the meter and the body grade; blend across 0.35-0.65 | art 6 |
| E4 | Cream fringe inside every outline reads as blur (D2 warm rim) | Drop it, or 1 px on the lamp side only. Outline crisp at 2 CSS px | art 3, owner "blurry" |
| E5 | Outline traces non-characters (ring round the faded stub, scrap and black blob on the desk, opaque player on the van roof); serrated hands | Outline mask built from character meshes only; occluded parts as a 30% role fill with a dashed or thin rim (x-ray); hands smooth | art 4, art 13, owner "blocky" |
| E6 | Cones vanish on lit floor at stages 0-2 | Rim always drawn; on amber floor a cool lavender fill instead of darkening | art 5 |
| E7 | Stacks pools are octagons and clip to 255; lit tops clip white | Same smooth pool path as the yard; soft shoulder above 0.8 so peaks sit near 235 | art 8, art 11 |
| E8 | Lamp lens reads cream, stubs float ~150 px off their pools | Lens graded to pool amber (#c89048 after the grade); a faint light cone or rod line ties stub to pool, or the pool centre sits under the stub | art 7 |
| E9 | Magenta lock icon off-palette; one guard stacks "?" ring, bubble and ground ring | Cream glyph on a dark disc, amber when "opens at"; while a bubble shows, hide the ground ring | art 12, art 14 |
| E10 | First-minute GPU-process stalls of 317-483 ms after load | At warm-up, render the whole level once (culling off, every cell, both shadow passes, the torch cube) behind the briefing. Then a headless check: 0 frames over 100 ms in 3 fresh-page × 60 s | perf 1 |
| E11 | Audio tick froze 363 ms (lazy reverb build) | Build every zone's reverb during the briefing | perf 2 |
| E12 | ~35 MB of colour attachments nobody reads; heap churn 58-62 MB/s | Depth-only shadow targets if r187 allows; find the third full-size RGBA8; cut per-frame allocations in the updaters (target ≤20 MB/s) | perf 9, 11 |

## Fixer F: movement, camera, click (game iso). Runs after E.
| # | Issue | Target | From |
|---|---|---|---|
| F1 | **Regression.** Held moves start 142-182 ms late (130 ms tap window) | Begin translation once the body is within 75° of the new direction (60-80 ms); a release under 130 ms still ends as a pure turn (≤0.05 tiles). One 75° threshold for step hold, snap and turn clip (carry-over). Key → first move ≤80 ms | gameplay 3, ux 10, carry-over |
| F2 | **Regression.** Camera jerks 166-211 px per 350 ms on turns, corners, arrivals | Cap look-ahead and smooth it (critically damped); on click routes aim at the route end. ≤80 px per 350 ms; settle still ≤0.25 s | gameplay 4 |
| F3 | **OWNER.** Running between doors gets blocked; the paths feel narrow | No snag at doorways and corners: check the collision radius against 1-tile doorways, slide along walls and frames, round corners, nudge into door openings. A scripted run through every c1-l3 doorway with no stop over 50 ms | owner |
| F4 | A click on the van grinds 1.3 s at its front | A click on a prop resolves to the nearest reachable floor on the clicked side; no oscillation (heading flips) ever: stop if progress < 0.1 tiles in 0.3 s | gameplay 7, ux 14 |
| F5 | Moving reversals and click starts slide at 152-180° for 67-100 ms | Same rule as standstill: over 75°, decelerate, turn clip (≤x1.5), then go | gameplay 10 |
| F6 | Stop clips squeezed to x1.83-2.17 | Trim the clip start instead; rate 0.8-1.4 everywhere | gameplay 11 |
| F7 | "Guard in the way" parks the player 1.6-2.1 tiles from the guard, after walking toward him | Don't move toward the guard: stop where the route first enters danger, or don't start; show the note at once | gameplay 9 |
| F8 | North clamp holds the player at the screen edge under HUD cards | Clamp may overshoot the level bounds into the backdrop; the player stays in the central 60% | gameplay 12 |
| F9 | A click is moved 2.5 tiles without telling the player | Keep the ≤2-tile rule; when the target moves, show the marker at the real end | ux 14 |

## Fixer G: HUD, words, onboarding (game iso). Runs after F.
| # | Issue | Target | From |
|---|---|---|---|
| G1 | Locked passage door says three different things | One message everywhere: "Locked. Opens in 1:35" (real-time countdown) or "Needs a card", from the same data; the objective card mentions the wait or the other way | ux 2, gameplay 1 |
| G2 | Two time units (game clock ~3x vs real-second countdowns) | All player-facing times in one unit: real-time countdowns ("in 1:35") for locks, alerts and shifts; the clock stays as flavour | ux 3 |
| G3 | Spot beat shows stale and wrong lines; three bubbles at chase | A stage change clears the old bark; at most one bubble on screen near the player at stage ≥3; the coin bark only if a coin landed | ux 4 |
| G4 | Civilian cone reads as decoration (thin lilac outline) | Civilian cones filled like guards' in a distinct hue | ux 5, gameplay 2 |
| G5 | HUD panels collide in the top band | Door card, radio card and tags never overlap the clock or each other (stack or dock) | ux 6 |
| G6 | Planning tools never introduced; strip vanishes at stage 1 | First-minute strip adds Tab plan · Z routes · F1 keys; a danger hint replaces it only during stage ≥1 and the strip returns after | ux 7, 9 |
| G7 | Mechanic lesson fires mid-danger | At stage ≥1 only "get out" hints; lessons in calm | ux 9 |
| G8 | Noise ring too faint, walk and carpet look the same; no near-miss cue | Ring 2 px, clearly sized by the hearing radius; a soft rim pulse when an unaware guard within 3 tiles gains meter | ux 8, gameplay 13 |
| G9 | Stage chip repeats the meter; "LAST SEEN" ghosts in calm | Chip only with an instruction; ghosts renamed "WAS HERE", shown only on Z/Tab | ux 11, 12 |
| G10 | Captions: carry-over (on by default, quieter) not visible | Remove the client first-boot override; captions smaller, faded, near the source | carry-over |
| G11 | Leftovers: Tab hides meter and objective; light and stage rows look the same; no highlight key; 2D/3D strips differ | Meter and clock stay on Tab; light as a bar with a sun glyph, stage as an eye; a hold-to-highlight key; one strip table for both views | ux 15 |

## Forge fixer (forge/). Alongside E.
| # | Issue | Target | From |
|---|---|---|---|
| R1 | Player faceless from above | A pale cream mask band 3-4 cm at the hood front | art 10 |
| R2 | Guard brim reads as an ear flap | Bill narrowed to ~100°, tilted 10° down, centred on the face | art 10 |
| R3 | Scuff decals read as pairs of leaves | Irregular smudges, no symmetric pairs, never inside pools | art 9 |
| R4 | Vault and stacks floors are one value | The same ±8% value noise and contact band as other floors | art 9 |

## Sim fixer (game/packages). Alongside E.
| # | Issue | Target | From |
|---|---|---|---|
| S4 | Walking away: Lowell trails at 0.74 tiles for 6.5 s and never grabs | A grab with a visible tell: within 1 tile for ≥0.5 s, a 0.4-0.6 s wind-up (tell event for the client), then detain; also covers the frozen-at-2-tiles case | gameplay 6 |
| S5 | Running away: he chases at 78% of run (target 90%) and gives up after 2.2 s | Find the loss (acceleration, corners, re-plans); chase at ≥88% on straights; give up only after line of sight is broken for ≥2 s or the gap passes 6 tiles | gameplay 6 |
| S6 | Hearing untested inside 2 tiles | A test: a walk 1.0-1.3 tiles behind an unaware guard on hard floor raises his meter | gameplay 13 |

## Map pass (after round 4, owner-approved), items added this round
- The main route dead-ends at the locked passage door for ~70 s; the only other way is Lowell's lit room (gameplay 1).
- Lit spawn; the van civilian spots a 1.1 s walk left (gameplay 2, ux 5): spawn in the dark at about (7,22).
- Owner: maps feel narrow. Wider rooms, 2-tile corridors, look at the overall scale.
- Route ghost (Z) as a planning tool: future cones at t+2/4/6 s (gameplay 14).

## For the round 4 capture
- Run the pass toggles uncapped (perf 5, 6) before any pass work.
- Fix the headed-run write-up (perf 12): count frames after `Tracing.end` separately.
- A walk at 1.0-1.3 tiles behind Lowell (hearing), a run through every doorway, the 10-NPC stress scene (perf 10).
- Measure the production build load (perf 8).
- Deferred: desk per-tile lamp list (perf 7, 2.49 ms uncapped), shadow cache by default (perf 4), night grade folded into post (perf 6).
