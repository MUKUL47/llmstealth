# asset-forge critique, round 4 (final): art, style and game fit

Critic: blunt art, style and game-fit critic, round 4, 2026-12-17. Scope:

- re-check every A3 and AI3 item;
- judge the whole game view on the two full levels, `records-vault-full` (c1-l3) and `c1-l2-full`;
- answer the big question: are the assets good enough to start moving the game to 3D?

Judged against `llm-stealth/migration/art-direction.md` and the owner's round-3 switch to a chunky, KayKit-style cartoon look.

Evidence is in `critique/shots-art4/`. The numbers are in `_stats-<scene>.json`.

- **Harness:** `_harness.html` loads each scene `.glb` through `viewer/scene-player.js` (Three r187 GLTFLoader, the scene's own night preset, cameras, focus cut and silhouettes), the same path the viewer uses. The scripts are in `_jobs/`; `run.mjs` is the static server plus one headless Chromium on SwiftShader.
- **What the harness adds:**
  - `roomVis`: the share of each room's floor the iso camera sees, ray-cast at 0.3 m on a 0.5 m grid, under the current cut;
  - per-character masks: visible pixels, Michelson contrast against the surround, and the saturated share;
  - per-room visible floor luminance;
  - focus `__all`: every cuttable node hidden, a "walls-down" mock.
- **Cameras:** the game camera is the scene's `game` iso camera, ymag 7.06 at 1920×1080, which is about 76 px per metre. Room shots use the same angle and zoom, re-centred on the room.

## 1. Verdict

**Score: 7/10.** Rounds 1-3: 5, 6, 6.

This is the first round where the scenes look like a game. On `c1-l2-full`, the overview (`l2-02`) reads as a small KayKit-style diorama:

- an ops office with a desk, monitor, phone, printer and cooler;
- a lounge with a sofa and shelving;
- a tape library;
- a blue-lit server hall;
- two guards with torch beams.

Props, the room kit and the VFX now share one chunky language, and the night has mood without crushing the play space.

The round-3 blockers are fixed:

- doors draw (A3-1);
- the player is visible (A3-2);
- the night is lifted to a 0.49-0.63 frame spread at the game camera (A3-4);
- cones stop at walls (A3-7).

It is not a 9, because the stealth read still breaks in four places:

1. **The cut-away shows one room at a time.** With focus on the player's room, every other room is 0-42% visible. The guards there are flat pink cut-outs: no torch, no cone, no facing.
2. **Every cut prop has a black top.** The cut cap uses the background colour. Server racks, hide cabinets, lockers, the vault door and the lift turn into black holes or benches the moment their room is in focus.
3. **Exits don't read.** The main exit of c1-l2 has no visible glow.
4. **Characters are darker than their floors everywhere.** They read by hue alone.

All four are small or medium fixes. None needs new art direction.

**Answer to the big question: yes, start moving the game to 3D now.** Run the short must-fix list in section 5 in parallel; it is mostly view rules the port has to write anyway, plus one palette slot and two kit pieces.

## 2. Re-verification of round 3

| id | status | evidence |
|---|---|---|
| A3-1 pivots | **Fixed** | Every door leaf, the vault slab and the cabinet doors draw through GLTFLoader (rv12, rv06, l2-05). The viewer has no NaN workaround now. |
| A3-2 static cut hides the player | **Fixed** | Focus by room. With a room in focus, its own floor is 79-100% visible in all 14 rooms of records-vault-full and 63-100% in all 18 of c1-l2 (0.3 m; 0.79-1.0 at 0.9 m). The player is 100% visible in all three scenes at the game camera (rv01, l2-01, rvn01). New problem: A4-1. |
| A3-3 player is a hole | **Half** | No longer a hole: the hood carries a 0.6-0.7 saturated share in the full levels. But the player is still darker than the floor: Michelson -0.10 to -0.20 in the full levels and -0.27 in vault-night. Visible bodies have no rim or outline; `outline` is only used for silhouettes. See A4-6. |
| A3-4 night too dark | **Fixed** | Frame spread at the game camera is 0.49 (rv01), 0.60 (l2-01) and 0.61 (rvn01), against the 0.5 target. Unlit floors sit at luminance 0.045-0.06 (vault, lockers, stair); pool floors have a median of 0.15-0.21 and peak at 0.3-0.5. That is about 0.25-0.3 of a pool's median, but 0.1-0.2 of its peak. It reads as night and you can still see the route. |
| A3-5 two night presets | **Fixed** | All three scenes carry `lightsVersion` 2 and preset `night` (scenes.json). |
| A3-6 walls brightest | **Not fixed in the levels** | The palette is right, but the map converter hangs lamps on walls. The yard, lockers, cage and corridor walls next to a lamp render near-white (rv01, rv09, l2-02, l2-05). See A4-4. |
| A3-7 cone through walls | **Fixed** | The fan is clipped by occluders, stops at walls and doors (rv12, rv07, l2-06) and follows the head. New problem: the fill is too faint (A4-5). |
| A3-8 one-sided door cues | **Half** | The top-face lint exists, and the build warns that `door_vault` faces away from the camera. But when the anteroom or vault is in focus, the vault door is cut to a black slab with a lilac floor line (rv06c, rvn02). "Time-lock, locked" does not read. See A4-2. |
| A3-9 tall props hide the floor | **Fixed, with a new problem** | Shelves and racks are cut with their room (rv07, l2-04). But their caps are black (A4-2). |
| A3-10 characters against props | **Half** | Props and kit are fully chunky. The characters are reshaped semi-real bodies: thin limbs, a modest head and real faces in the close cameras (rv11, l2-12). Fine at game zoom. |
| A3-11 rooms read as a test map | **Mostly fixed** | Dressing is placed everywhere through the scatter sockets and the converter. The c1-l2 rooms read as real rooms; in records-vault the stacks, desk and cage do. The vault (the objective room) and the yard are still bare (A4-11). |
| A3-12 staging slips | **Not fixed** | The archivist still stands. His feet behind the desk draw as a lavender silhouette, so he looks as if he is standing on the desk (rvn01). |
| A1-18 stale per-state files | **Not fixed** | `out/*.open.glb`, `fuse.box.cut.glb`, `light.switch.off.glb` and others are still there. |
| AI3-1 focus cut plus x-ray | Done | Works. Policy problem: A4-1. Fragment silhouettes: A4-8. |
| AI3-2 night targets as a lint | Half | The spread target is met in the scenes. There is no scene-level contrast or room-visibility lint; my harness numbers are not in `validate/`. |
| AI3-3 role rim as data | Half | `extras.forge.outline` ships. No pass draws it on visible bodies. |
| AI3-4 top-face state cues | Half | The lint exists, but the cut black cap erases the cues (A4-2). |
| AI3-5 wall value | Fixed in data | Undone by lamp placement (A4-4). |
| AI3-6 clipped cone | Done | Runtime fan with 48 rays. |
| AI3-7 dressing pack | Done | 15 items, placed in both levels. |

## 3. Findings

Severity: Critical, High, Med or Low. Size: S (under 2 h), M (half a day), L (more).

| id | finding | evidence | fix | sev | size |
|---|---|---|---|---|---|
| A4-1 | **Single-room focus hides the rest of the level.** With the shipped focus (yard, landing), other rooms are 0-32% visible (records-vault) and 0-42% (c1-l2). The passages and corridors are 0-2%. Guards in those rooms show only as flat role-colour silhouettes. Their torch beams and cones are behind the walls, so you can't tell which way they face or what they see. Doors, hide spots and the objective in other rooms are hidden. The 2D game shows the whole plan. Its stealth loop (plan the route, time the guard) needs the next room, not just this one. With every camera-side wall cut (`__all`), the levels read at a glance: guards, cones, hide spots, the objective, doors (rv03, l2-03). | rv02 against rv03; l2-02 against l2-03; `visNone`, `visDefault` and `visAll` in the stats | Make "walls down" the game default: cut every camera-side wall and tall prop level-wide to the 0.3 stub, and keep only the level's outer back walls full height. Keep `focus` for photo mode or a "walls up" toggle. At minimum, cut the player's room, the cursor's room and every room a guard is in. | High | M (game rule; the data exists) |
| A4-2 | **Cut props have black tops.** `cut.cap` is `#0b0e14`, the background. Walls override it with `wall.cap`, but every prop cut at 0.3 gets a black poché. Results:<br>• 30 server racks become black blocks (l2-04, l2-03);<br>• hide cabinets and lockers become black boxes or an empty tray (rv06c, rvn02);<br>• the time-lock vault door becomes a black bench (rv06c);<br>• the lift becomes a 2 m black pit in the middle of the security room (rv12);<br>• a cut open door leaf reads as a board on the floor (rvn02, l2-12).<br>On a near-black background, black reads as a hole in the floor. And it hides the exact props a stealth player needs: hide spots, the objective door. | the shots above; `palettes` `cut.cap`; `specs/*.json` `cut: {at: 0.3}` with no `cap` | Cap each prop in a lighter tone of its own top colour, and interactables in their signal colour (hide grey-blue, locked magenta, use cyan). Keep the top-face signal decal on the cap. Lint: no cut cap darker than the floor it stands on. | High | S |
| A4-3 | **The main exit of c1-l2 has no visible glow.** `exit_main_glow` sits at the stair's centre, under the stair mesh. The only cue is a thin blue floor strip (l2-12). The art direction says exits glow from under with two climbing chevrons and are never dimmed. The van exit in records-vault reads (rv01b). | l2-12, l2-13 | Place `glow.exit` at the foot of the flight, outside the footprint, and add a ~3 cd light pool. Lint: each exit's glow at least 70% visible from the game camera. | Med-High | S |
| A4-4 | **Walls next to lamps are still the brightest large surfaces.** The converter puts `lamp.ceiling` hard against walls. The lit wall faces blow to near-white and pull the eye off the floor (A3-6 again). | rv01 (yard west wall), rv09 (lockers), l2-02 and l2-05 (corridor walls) | In `map-to-scene`, offset lamps at least 1 m into the room. Scene lint: wall face luminance under 0.8 × the brightest pool floor. | Med | S |
| A4-5 | **The view cone is too faint to read at game zoom.** Fill opacity is 0.14 and the rim is a 1 px line, so it reads as stray amber threads (rv12, rv07, rvn02). The torch beam carries the read on its own. | `scene-player.js` fan material; rv12 | Pick one, owner question 3. Either a committed floor cone (fill about 0.25, a 2-3 px rim, the dashed dark-range arc already in `cone.view.guard`), or none, as the 3D art direction ("no cone by default") allows. Half-visible is the worst of both. | Med | S |
| A4-6 | **Every character is darker than its floor.** Michelson contrast:<br>• player -0.10 to -0.27;<br>• guards -0.12 to -0.36;<br>• civilian driver -0.54 to -0.68 (a dark hole in the yard, rv01).<br>Characters read by hue only (hood, cap, yoke). That fails in grey (rv01c) and in dark rooms. | stats `michelson`; rv01c | Ship the role outline on visible bodies as well, as a game pass using `extras.forge.outline`. Or lift each body one value step above the floor tones. Lint: \|M\| ≥ 0.25 with positive polarity, or outline pixels at least 15% of the figure. | Med | S-M |
| A4-7 | **The kit has no diagonal or round walls.** c1-l2's diagonal ops glass and two round walls (`ring-nw`, `ring-se`) are dropped (report `unmapped`). The art direction requires "angled and round walls". A level ported today loses walls the sim uses for sight and collision. | `scenes/mapping/c1-l2-full.report.json` | Add a scaled straight piece (any length and angle, end caps, cut rule) and an arc piece (radius, sweep, segment count) to the kit, and map both. | Med (High for any level that uses them) | M |
| A4-8 | **Silhouettes show fragments.** The x-ray draws only the hidden part of a body. Examples:<br>• a pink patch on the console front (rv12);<br>• "pink trousers" under a lit torso (rv06b);<br>• lavender "socks" on the civilian behind a stub (rv09, rvn01).<br>These read as decals on props, not as "a person behind this". | rv12, rv06b, rv09, rvn01 | X-ray only behind occluders of 1.2 m or more (walls, doors, tall props), not desks and consoles. Or draw a full-body outline once any part is hidden. | Low-Med | S |
| A4-9 | **Inaccessible blocks inside the plan render as void.** The centre of records-vault (between the passage, the desk and the vault corridor) is a black hole the size of a room. It reads as missing floor. | rv02, rv03 | Fill solid map cells with a roof cap at wall height in the wall-cap tone. | Low-Med | S |
| A4-10 | **Hot spots.** The ramp floor reaches luminance 0.58-0.68, the brightest floor in the level, near-white (rv03). The van windscreen glares (rv01). | stats `floors.ramp` | Darken the ramp floor slot or move `lamp_ramp`. Use a darker glass tone on the van. | Low | S |
| A4-11 | **The objective room is the least dressed.** The vault in records-vault is an empty violet floor with two cut low shelves, with the ledger lying on the floor in a corner (rv10). The yard is a van, crates and bay lines. A 2 m lift block sits mid-room in the security office. Cable runs read as loose planks (vault) or a 4 m black crack (desk). | rv10, rv12, rv06b | Vault: racks or deposit drawers along the walls and a table or pedestal for the ledger. Cable runs: a lighter tone, shorter, and along the skirting. Lift: against a wall, with its door facing the room. | Low | S-M |
| A4-12 | **Characters are less chunky than the props.** Props, kit and VFX are one family; the characters are semi-real reshapes with real faces (rv11, l2-12). The sheet still holds `chair.office.hi` (18,380 triangles) and `server.rack.hi` (19,988), which are off-style. | `_sheet.png`; rv11 | Leave it until after the port. If close cameras or photo mode matter, push heads, hands and face flattening further. Retire or re-tier the two `hi` props. | Low | M |
| A4-13 | **Staging.** The archivist stands (A3-12). In vault-night the guard's loop passes 1 m from the crouched player. The game camera at the map edge leaves 45% of the frame empty (rv01); the game will clamp it. Stale per-state files (A1-18). | rvn01, rv01 | Scene-spec edits only, plus deleting the stale files. | Low | S |

Not a finding: with focus on a room, the cut works everywhere I tested (32 rooms, two levels). The x-ray works for all three roles, including the player in green (l2-06).

## 4. Improvements

| id | what | inspired by | fit | effort | impact |
|---|---|---|---|---|---|
| AI4-1 | **"Walls down" as the default view, "walls up" as a toggle.** All camera-side walls and tall props are cut level-wide; full height only on the outer back edge. | Invisible Inc. gives the player the same information as the enemy and time to plan (PC Gamer review). Shadow Tactics as "a game of almost perfect information" (Game Developer deep dive). The Sims "walls down / cutaway" modes [memory]. | Data already there (`cutFor`); one game rule. | S | High |
| AI4-2 | **Coloured poché.** A cut cap takes the prop's top tone, or its signal colour for interactables. Architectural sections use black poché on white paper; on a night background the logic has to invert. | KayKit and Kenney dioramas keep top faces as the lightest plane [memory]. | One palette rule in `applyCut` plus a lint. | S | High |
| AI4-3 | **Scene readability lint.** Turn this round's harness numbers into `validate/scene-read.test.mjs`:<br>• room visibility under the default cut;<br>• character \|M\| and polarity;<br>• exit-glow visibility;<br>• wall-versus-floor luminance;<br>• black cap area. | Clint Hocking on lighting hurting stealth readability (round 3 source). | `_harness.html` `roomVis` and the masks port almost as they are. | M | High |
| AI4-4 | **A role outline on everyone,** with the silhouette for behind-wall parts only. | Shadow Gambit's one-colour faction read (dev diary #3). Mafia III's intel view renders tagged objects un-occluded and silhouetted (Game Developer). | `extras.forge.outline` already ships. | S-M | Med-High |
| AI4-5 | **Angle and arc wall pieces** with the same trim, cap and cut rules. | Modular kits pair straight runs with corner and diagonal pieces (KayKit, Kenney kits [memory, not verified this round]). | Kit specs plus a mapping-table entry. | M | Med |
| AI4-6 | **Commit to one cone style.** A floor fan at about 0.25 fill with a crisp rim, the dashed dark-range arc and the alert wedge, or torch-only. | The Shadow Tactics single-cone rule (one cone at a time to avoid clutter). | `cone.view.guard` already carries the arc. | S | Med |

## 5. Readiness checklist: can the game move to 3D? (art side)

**Yes.** The asset contract is stable:

- `extras.forge` namespace;
- one night preset;
- cuts, states, signals and sockets;
- performance tiers;
- whole levels convert from the game's map files.

The look is coherent. What remains is mostly view policy, which the 3D port has to write anyway.

| # | item | status | before porting? |
|---|---|---|---|
| 1 | Doors, pivots and states load in Three r187 (the game's version) | done | — |
| 2 | One night preset, units, a frame spread of at least 0.5 at the game camera | done | — |
| 3 | Whole levels convert from the map files, with set dressing | done for c1-l3; c1-l2 loses 3 wall shapes | — |
| 4 | **Cut cap colour (A4-2)** | open | **must, S** |
| 5 | **Default cut-away policy (A4-1)**: walls down, or at least player room + cursor room + guard rooms | open | **must, owner decision, then M in the game** |
| 6 | **Exit glow visible at every exit (A4-3)** | open | **must, S** |
| 7 | **Angle and arc wall pieces (A4-7)** | open | **must for c1-l2 and any level that uses them; c1-l3 can start without** |
| 8 | **Lamp-to-wall placement rule (A4-4)** | open | **must, S** (it sets every level's value hierarchy) |
| 9 | **Character outline on visible bodies (A4-6)** | data ships; no pass | **must in the game's first render pass, S-M** |
| 10 | Cone style decided (A4-5) | open | decide before the HUD and VFX port; S |
| 11 | Silhouettes only behind tall occluders (A4-8) | open | can wait |
| 12 | Solid-block roof caps (A4-9), ramp and windscreen hot spots (A4-10) | open | can wait |
| 13 | Vault and yard dressing, cable-run tone, lift placement (A4-11) | open | can wait |
| 14 | Chunkier characters and faces; retire the `hi` props (A4-12) | open | can wait (game zoom is fine) |
| 15 | Staging and stale files (A4-13) | open | can wait |
| 16 | Scene readability lint (AI4-3) | open | should land with the port so regressions show |

**Suggested order.** First, port c1-l3 (`records-vault-full`): it has no unmapped shapes. Land items 4, 5, 6, 8 and 9 in the same sprint. Add the wall pieces (7) before c1-l2.

## 6. Owner questions

1. **Default cut-away: walls down level-wide (full walls only on the outer back edge), or focus room only?** Recommendation: walls down. Focus by one room hides 60-100% of every other room and every other guard's facing (A4-1, rv02 against rv03).
2. **Cut caps: tinted by the prop and its signal (recommended), or keep black poché?** Black reads as holes on a night background and erases the hide spots and the vault door (A4-2).
3. **View cone in 3D: a committed floor cone, or torch beam only?** Recommendation: a committed floor cone at about 0.25 fill with a crisp rim, because the 2D game teaches players to read it. The current faint fan is the worst of both.
4. **Start the 3D port with c1-l3 now, while the kit gains angle and arc walls for c1-l2?** Recommendation: yes.
5. **Characters: accept the current semi-chunky bodies for the port, and push KayKit proportions later?** Recommendation: yes. They read at game zoom, and the leg-length constraint (clip reuse) is real.
6. **Delete the stale per-state files in `out/`?** Recommendation: yes. Open since round 1.

## 7. Top 5

1. **A4-1, AI4-1:** walls down as the default view. The whole level becomes readable at a glance, like the 2D plan.
2. **A4-2, AI4-2:** tinted cut caps. Racks, hide spots, the vault door and the lift stop being black holes.
3. **A4-6, AI4-4:** a role outline on visible bodies. Characters stop relying on hue against darker-than-floor bodies.
4. **A4-3, A4-4:** exit glows placed where the camera sees them, and lamps moved off the walls.
5. **A4-7:** angle and arc wall pieces, so c1-l2 and later levels port without missing walls.

## Shots

records-vault-full:

- `rv01-game-t0` and `rv01c` (grey): the game camera on the player.
- `rv01b`: the player and driver, 3×.
- `rv02`: overview with the default focus (yard).
- `rv03`, `rv03b`: overview, walls-down mock.
- `rv04`: no cut.
- `rv05`, `rv05b`, `rv05c`: the security desk with focus desk, with focus yard, and without silhouettes.
- `rv06`, `rv06b`: anteroom and vault focus.
- `rv06c`: the vault door cut, 3×.
- `rv07` stacks, `rv08` corridor, `rv09` lockers.
- `rv10`, `rv11`: the close cameras.
- `rv12`: the desk guards, about 2.4×.

c1-l2-full:

- `l2-01` and `l2-01b`: the game camera and the player at 3×.
- `l2-02`, `l2-03`, `l2-11`: overview (default, walls down, grey).
- `l2-04`, `l2-04b`: the server hall in focus.
- `l2-05` ops, `l2-06` corridor, `l2-07` tape, `l2-08` tech.
- `l2-09`, `l2-10`: the close cameras.
- `l2-12`, `l2-13`: the exits.

records-vault-night:

- `rvn01`, `rvn01b`: the game camera.
- `rvn02`: the player zoomed.
- `rvn03`: the close camera.

## Sources (read 2026-12-17; 3 searches)

- Invisible Inc. information design, reviews: https://www.pcgamer.com/invisible-inc-review ; https://www.gamedeveloper.com/design/lesson-the-problems-of-modern-stealth-design-and-how-invisible-inc-solves-them (excerpt truncated before its visibility section)
- Shadow Tactics detection deep dive (single view cone, "almost perfect information"): https://gamedeveloper.com/design/game-design-deep-dive-dynamic-detection-in-i-shadow-tactics-i-
- Mafia III intel view (tagged objects un-occluded and silhouetted): https://gamedeveloper.com/programming/intel-view-in-mafia-iii
- Clint Hocking on lighting and stealth readability: https://gamedev.net/news/3499-splinter-cell-designer-says-modern-lighting-has-made-stealth-games-harder-to/
- Room-wall fading in 2.5D (general practice): https://godotengine.org/qa/140216/fading-room-walls-5d-perspective-when-player-enters-the-room
- Carried from earlier rounds: Shadow Gambit dev diary #3, and the KayKit and Kenney packs.

Not verified: no source was found for how Desperados III or Shadow Tactics cut building interiors and roofs (two searches). The Sims cutaway modes, the KayKit and Kenney top-face value rule and their diagonal wall pieces are [memory].
