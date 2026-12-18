# 2D to 3D translation map

Source: every file in migration/systems, art-direction.md, ux.md; DESIGN.md 3D and first-person tests (2026-12-14), the first-person mockups (2026-12-15), the round 3 art, UX, gameplay and audio entries and "Budget" (2026-12-17); `hub/looks.json` and `hub/looks/dh-*.png` (the isometric look comparison, 2026-12-17); `team/research/asset-packs.md` and `team/research/open-3d-tools.md` (2026-12-17). Direction, camera, occlusion and performance sections: DESIGN.md 2026-12-17 ("2D retired", "Forge merges into this repo", "Performance headroom", the iso occlusion entry with the owner's 4 answers, "Walk mode feedback", "Game unfrozen for the 3D switch", "3D step 1 done", "3D step 2 done", "3D steps 3 and 4 done", "Owner's first 3D play"), `team/handoff/3d-step1-loader.md`, `3d-step2-anim.md`, `3d-step3-stealth-camera.md`, `forge/DECISIONS.md` round 4 entries, `forge/README.md` ("Scene performance and stealth contract", "Viewer"), `team/research/iso-occlusion.md`. 2026-12-18 additions: DESIGN.md from "3D critic round 1" to "Loop 1 fixer B"; `team/handoff/3d-fix1.md`-`3d-fix4.md`, `3d-look.md`, `3d-perf.md`, `loop1-fixA.md`, `loop1-fixB.md`; `forge/critique/loop1-art-fixes.md`; `forge/DECISIONS.md` scale fix, lamp occlusion and character merge, lamp range, loop 1 art fixes, lamp stubs; code `game/apps/web/src/facing-rule.ts`, `iso/quality.ts`, `iso/look.ts`, `iso/overlay-rules.ts`, `iso/follow-camera.ts`.

## Direction now (owner, 2026-12-17)

- **2D is retired.** The owner: "consider from now that 2D is gone". The target is a **3D isometric game in the browser (Three.js), fixed camera** (DESIGN.md, "2D retired"). The first-person and third-person columns below are kept as history and as options for a later rebuild; they are no longer the plan.
- **Forge outputs are the art.** The asset forge (`forge/`, merged into this repo on 2026-12-17) builds every prop, kit piece, character, clip and effect from JSON specs as glTF plus a manifest. The game reads only `forge/out/` through `game/tools/forge-sync.mjs`; the forge never imports the game (DESIGN.md, "Forge merges into this repo").
- **The sim and the bus are unchanged.** The deterministic 20 Hz sim, the layers and the event bus stay as they are; only the presentation layer changes. 2D sprite and art-pack work has stopped (DESIGN.md, "2D retired").
- Browser first: file size and compression, load order, performance tiers and simple clips only are the forge's priorities; engine kits (Godot, Unity) stay standard but untested and are frozen until an engine is chosen (`forge/DECISIONS.md`, owner entry and tech critic round 4).
- Readiness (tech critic round 4, `forge/DECISIONS.md`): a static 3D build is about 1.5 days away. Game-side sizes: loader 2-4 h, hinges and vertex colour 0.5 day, manifest re-sync under 2 h, level loading 0.5 day or more, characters with a locomotion runtime 2-4 days. Port c1-l3 first (art critic round 4).
- **Game unfrozen for the 3D switch (owner, 2026-12-17: "start it, don't wait").** Order, c1-l3 first: 1 loader and a static 3D level; 2 the animation driver; 3 the stealth view with the 4 occlusion rules; 4 camera and controls (reusing walk mode); 5 a demo. Steps 1-4 are done (next section); the demo checkpoint is under way.
- Defaults until the owner says otherwise: the 2D view stays as a **debug view** (F3 toggles; layer 0 keeps working); no gltfpack install. The player walk default was overtaken by speed set B (systems/movement-stances.md).
- **Owner's first 3D play (2026-12-17):** "the amount of improvement it needs is massive because the whole game is changed; also the player models are relatively bigger than the rest." A 3D critic (round 1) measures character scale first, then critiques the whole game and ranks fixes (`team/critique/3d-r1/`; results not in yet). The game runs at `demo.html` (`?view=iso`); the root `index.html` is the old map viewer.
- **3D critic rounds 1 and 2, then the owner's verdict (2026-12-18):** after two critic rounds and four fix rounds the owner played again: "characters take forever to rotate and turn", "it looks ugly", the feel is missing, outlines blurry and blocky, movement "absolutely garbage", click-to-move goes the opposite way, too many things going on. Order: a **critic and fix loop of 3-4 rounds** on the 3D experience before any new development (owner's final number). Each round: one capture pass (videos, shots, GPU stats on the real 780M), then 4 scoped critics in parallel (UX, Art, Performance, Gameplay and feel) judging motion from recordings, one merged ranked fix list, game fixers one at a time, a forge fixer alongside. Loop 1 is done (next sections). Working rule after that: after any major implementation, 1-2 critic and fix loops, then continue.
- **Owner-approved bold moves (critic round 2):** camera at about 50 deg (the 1.1 m wall-cut idea dropped); a two-value night (lit is warm, dark was approved as "one flat blue"; superseded by the owner's own screenshot feedback "why blueish": dark is one slate hue with shading inside it, settled 2026-12-18); unseen rooms drawn as a hatched blueprint instead of black pits. All built (section "Built in the game: 3D fix rounds and loop 1").
- **Loop 2 (2026-12-18):** capture, 4 critics and a merged fix list (`team/critique/loop2/FIXLIST.md`); the forge art fix, the sim fix (chase speed, walk hearing floor, breathers) and fixer C (click-to-move, feedback, controls) are done (section "Built in the game: loop 2"); fixer D (grade and render) was still running at this sync. **Owner (2026-12-18): the c1-l3 map pass comes right after critic round 4, before new features** (levels/c1-l3-records-vault.md "Map pass").

## Camera and occlusion rules (3D iso view)

Source: `team/research/iso-occlusion.md` (18 sources), DESIGN.md iso occlusion entry and owner answers (2026-12-17), `forge/DECISIONS.md` art fixer round 4.

**The rule:** rendering never hides what the player may know, and never reveals what the rules hide.

Occlusion (how walls get out of the way):

- **Walls down level-wide** is the default cut policy. Walls, doors and tall props on every room are cut to a low band at 0.9 m (`cut.low`); the room in focus drops to a 0.3 m stub. A "walls up" toggle stays. Room floor visible from the game camera went 0.33 -> 0.73 on the full Records Vault and 0.20 -> 0.63 on the full Dead Hours (`forge/DECISIONS.md`, art fixer round 4).
- **Own-colour caps:** a cut wall's cap uses the cut solid's own colour, shaded darker, never black. The coping on top of a wall is now one step **lighter** than the wall face (1.25-1.8:1, loop 1 art fix 2026-12-18; round 4 had it darker), with a darker skirting band.
- **Camera at 50 deg** elevation (owner, 2026-12-18; was 35 deg). At 35 deg height read 1.43x and made characters look big.
- **Floating parts hide with their cut:** a door's mesh whose lowest point is above 1.5 m hides while the door's cut parts are hidden (the opened roll-shutter curtain read as a dark rod over the desk room).
- **Vehicles cut like walls:** a vehicle drops to a 0.9 m stub while the player stands in its screen shadow (behind test along the line through his waist), so the x-ray rim does not paint him over the roof.
- **Role outlines and rims:** visible characters get a role-colour hull outline and a small value lift; a body hidden behind a wall shows as a role-colour rim with dither, not a solid fill. X-ray only behind occluders of 1.2 m or more, and always the whole outline (iso-occlusion.md section 4; critic A4-8).
- The x-ray rim shows only while a blocker 1.2 m or taller is between the camera and the body (3D fix round 1); guards get it only while they are **known**.
- Dither only on the remaining full-height walls; roof or upper-floor lift from c2-l1 (iso-occlusion.md).

Information (what the player is shown):

- **The "known" rule (owner answer 1):** a guard the character can't see draws only as traces (footstep pulse, last-seen ghost, torchlight under the door), even though walls cut low let the camera see into his room. Each guard needs a per-guard "known" flag (in line of sight, revealed by a peek, or behind an open door) that picks visible, x-ray or traces only. The forge viewer still shows everyone; that is a look test, not the rule.
- **All known cones at once (owner answer 4)**, crisp, clipped by walls, with the detection wedge filling. Fallback if the chapter 4-5 levels get crowded: nearest 3 plus the hovered guard (iso-occlusion.md).
- Off-screen markers for known guards; sound rings as today.
- **Route ghost (owner answer 2):** hold a key to draw each known guard's next 6 s routine as a dotted floor path with an end-facing tick. **Time slows while the key is held.** The research proposed copying the sim state and stepping it headless with the director off, labelled "routine"; the sim has no snapshot yet, so the game replays a spare run from the command log instead (next section, Z key, 0.3x). It obeys the known rule.
- **Lure forecast (owner answer 3), from chapter 2:** while aiming a lure, show which known guard reacts, his walk, and his facing on arrival. It is an **assist**: on for Easy and Normal, off on Hard, and using it costs the ghost star. Not doing: timeline scrub or Shadow-Mode-style queues.

## Camera spike: walk-mode follow camera

Source: `forge/DECISIONS.md` "walk mode landed" (2026-12-17), `forge/README.md` "Viewer". Walk mode in the forge viewer is the spike for the game's 3D camera and controls step; it has no game logic (no detection, guards keep their baked loop).

- Camera: the game's fixed iso camera with a damped follow, **0.22 s lag, 1.6 m look-ahead, zoom 1-2.6x** (mouse wheel). The cut-away follows the player's room and holds the last room while the player stands in a doorway.
- Controls: WASD relative to the camera, click to move, Shift to run, C steps stand / sneak / crouch, E opens or shuts doors and hides in lockers, Esc leaves.
- Gait speeds, playback rates, turn rates, eases, turn clips and stop clips come from the forge manifest; collision is a 0.28 m circle against the physics boxes between 0.25 and 1.2 m high.
- Found so far: reversing from a standstill takes about 1.6 s under the 120 deg/s turn contract and feels slow; guards aren't solid; cones ignore door state; crouched turns have no clip; about a 0.3 m snap onto a locker's use spot.
- Owner feedback (DESIGN.md, 2026-12-17): it works, but walk and run need improvement and the hand movement looks weird. The forge's locomotion polish fixed the wrists (CMU clips came through bent about 90 deg), the uneven mitten curl and arms passing into the chunky bodies, and made `walk_player` (asset-inventory.md section 0). Walk mode itself was the jog played as walk.
- Ported to the game as step 4 (previous section). Walk mode in the forge viewer stays a look test and keeps showing every guard.

## Built in the game: 3D steps 1-4 (c1-l3, 2026-12-17)

Source: the three step handoffs in `team/handoff/` and DESIGN.md. Everything below runs on the real deterministic sim; only the view changed.

### Step 1: static level from a forge set

- The level draws the forge's static set (`records-vault-full`), loaded as standard glTF; the forge's `extras.forge` data (sockets, pivots, entity ids, cut and shadow flags) is read as node metadata.
- **Binding:** a set node binds to a sim entity when its forge entity id equals the map entity's name. Lamps carry no entity id and bind through their light's `for` field (the map id with `_` for `-`). c1-l3: 48 named map entities, 41 bound (29 by id, 12 lamps), 7 unbound (player start, 3 guards and the van driver drawn as characters, 2 vault lamps missing from the set). Binding re-runs on restart, rewind or level change.
- **Per frame:** door-like entities blend their pivots from the manifest's closed to open state when the sim opens them (doors, vault slab, shutter, gate leaves); material states pick open, else locked, else unlocked; a lamp's sim light sets its intensity (0 when off, so the lit count never changes); a taken pickup hides its node; a moving entity (the van) shifts its node; current objectives get a pulsing floor ring.
- Look rules as in the forge viewer: walls down plus the focus-room cut, the moon shadow fitted to the focus room plus a margin, a fixed pool of 8 lamps nearest the player re-ranked only when the focus room changes, the set's baked AO, ACES tone mapping at the set's exposure.
- Budget in play: at most 2 shadow lights (the moon and the nearest guard torch); torch pool cut to 2. Software-GL readout at start: 274 draws including the shadow pass, 227k triangles, 8 lamps lit (not a GPU figure; the 11.5 ms rule must be measured on the 780M).
- Gaps: the vault lamps are missing from the set; lamp placements lack entity ids; hide spots need an "occupied" or "opening" state from the sim; the sim's light field no longer tints the floor over a set (the set's lamps give the lit and dark read).

### Step 2: animated characters

Skinned forge characters (player, guards, civilians) replace the capsules, driven by the animation driver: systems/animation-driver.md.

### Steps 3 and 4: stealth view and camera

How the owner's 4 rules are built:

1. **Traces only for unseen guards.** "Known" is the existing player-view visibility (option B: line of sight, peek, open door, same room, near); nothing new is invented. The view also gates the character nodes, so nothing draws an unknown guard through the cut walls. During the caught replay the replay's own list is used, so the catcher shows. Traces: last-seen ghosts with a dashed cone, heard pulses with footprints facing along the guard's previous step, torchlight under closed doors.
2. **Route ghost.** Hold **Z** (iso view only). Known guards and captains get a dotted floor path of their next 6 s (120 ticks) with a facing tick at the end, labelled "ROUTINE next 6 s, if nothing changes". Time eases to **0.3x** while held and back to 1x on release. The forecast is a spare run replayed from a fresh start with the rewind command log, stepped with the player stopped; it never touches the live run (tests: deterministic, equals what the live run then does, live state hash unchanged). The demo has no LLM director, so "director off" holds by construction. A guard who leaves sight drops out of the drawn forecast.
3. **Lure forecast.** Only the hook and the setting exist: on for Easy and Normal, off on Hard; once used, the debrief voids the ghost star. Nothing calls it yet (lures come from chapter 2).
4. **All known cones at once,** clipped by the sim's sight segments, each with an outline and a detection wedge that fills from the eye with the meter (fill opacity 0.3 + 0.15 x meter; 1 px outline, judged subtle).

Also drawn: role-colour outlines, the x-ray rim on the player and every drawn (known) character, stage icons over guards (? curious or suspicious, ! alerting or spotted), the player's noise rings, exit glow, the LAST SEEN marker, all from forge VFX with plain fallback shapes.

Camera and controls (walk-mode port; the numbers below are as built in step 4 and are superseded by loop 1, next section):

- Follow camera: smooth-damped, 0.22 s lag, look-ahead 0.45 s of movement capped at 1.6 m; a jump over 6 tiles (rewind, restart) cuts instead of panning.
- Zoom: mouse wheel, 1x to 2.6x (multiplied with the rig zoom).
- Left-click to move: walks to the clicked floor tile with the same steering intent as walk-to-cursor; cancelled by a move key, steering, Q, arrival within 0.5 tiles, or a 10 s timeout.
- Picking: a screen-to-floor ray of the fixed orthographic camera (matches a full raycast to 1e-6).
- Existing hotkeys unchanged; Z, left mouse and the wheel were unbound before.

Cost: one sim tick is about 0.27 ms; the replay budget is about 1 ms a frame idle and 4 ms while Z is held at 60 fps. Replays get slower late in a level (each refresh replays from tick 0, and a warm spare costs one extra tick per live tick).

To do (DESIGN.md and handoff): a world snapshot in the sim so forecasts don't replay from the start; fix the double-drawn player; on-screen hints for Z, click and zoom plus a pad button (an input binding); the lure-forecast setting in the shell; x-ray only behind occluders of 1.2 m or more (critic A4-8); torch beam meshes; off-screen markers in 3D (the 2D arrows still show); peek visuals; alarm beacon VFX. Forge: VFX sha256 in the manifest, a brighter ghost for night floors, a dashed path material, a thicker cone rim, entity ids on character placements.

## Built in the game: 3D fix rounds and loop 1 (c1-l3, 2026-12-18)

What a rebuild must keep, engine-agnostic. Numbers are in numbers.md "3D view"; three.js-only notes are at the end of this section.

**Scale (3D critic round 1).** The world is 1 m per tile everywhere (the old 1.25 m note is superseded). The player read big for five reasons: characters 1.92 m with a 1.9x head, walls cut to 0.9 m and desks 0.77 m, the van squeezed to a 4x3-tile footprint, 2D-era passages about 0.81 m clear with 0.77 m door leaves (door to character 1.08 against 1.28-1.5 in game guides), and the 35 deg camera. Decisions: characters 1.70 m, door leaf 0.90 x 2.20 m (ratio 1.29), van 5.0 x 2.1 x 2.45 m on a 5x2 footprint, main corridors at least 2 tiles (map pass still to do), camera 50 deg.

**Facing and turns (loop 1, owner's top complaint).** The body faces the travel direction for every move input; the mouse never sets facing; the player's sim turn is a 180 deg snap per tick and the view eases at 1,440 deg/s. Measured targets: 180 deg within 200 ms, 90 deg within 120 ms, a tap lands within 5 deg, walking backwards over 45 deg off travel at most 100 ms per change. Full rule: systems/movement-stances.md "Facing rule"; clip side: systems/animation-driver.md.

**Gait from the sim (loop 1).** The player's walk clip comes from the sim's gait and the held move intent, never from measured speed (no sneak blip on start); stop from a run plays `run_stop` in about 0.4 s.

**Click-to-move (loop 1).** A* on the sim's walk rules with body-wide smoothing, nearest-reachable fallback, a "Can't reach" cue, a stall cut-off and double-click to run (systems/movement-stances.md). The owner's "goes the opposite way" came from a straight-line steer grinding walls. Feedback: a ring that pops once and stays until arrival, a dotted path, both as depth-tested floor meshes so they hide behind tall props.

**Camera (fix round 4, loop 1).** Follow with look-ahead along velocity so the camera leads (the player used to drift toward the screen edge he walked at); zoom 0.7-2.6x; clamped so each screen-edge midpoint stays over the map plus 0.75 tiles, corners left out (a 45 deg view would pin to the centre), with the player kept in the safe part of the screen; the opening shot frames the van, the yard and the corridor mouth.

**Spotted beat (fix round 4, loop 1).** One beat per real spot: a 0.25 s slow-down, a small camera nudge toward the spotter, an edge "!" disc toward each off-screen spotter (amber while curious or suspicious, red from alerting), and a bigger popping "!" (0.85 m). Stage ups below spotted get only the icon pop and the edge cue. It re-arms once that guard falls to curious or lower. Reduced motion turns off the nudge.

**Two-value night (3D look).** The grade comes from the sim's own light field, split at the light meter's dark band (150 permille), so the floor can never disagree with the LIGHT meter. Lit surfaces pull toward one warm hue keeping their own luminance; dark surfaces are one low-saturation slate with a fixed moon for form and a lighter coping. Characters read lit or dark on the body: in the dark near-black with a cool rim; lit, a warm key; the player's value comes from the meter, others from the field at their feet, eased with a small hysteresis.

**Blueprint for unseen rooms.** A room counts as seen if the player is in it or any of its tiles passes the sim's player-view sight rule (peeks are ignored for now). Unseen rooms drop their set geometry and draw as a quiet plan: paper, sparse thin hatching that fades near seen floor, wall, door and prop lines. Unseen guards still show only as traces.

**Trustworthy cones.** Every known cone at once, clipped by walls; a flat darken-and-tint fill with a hard edge (dark under-ribbon plus bright rim); a dashed range arc; a **crouch-safe hatch** computed by sampling the sim's own senses rule (ground-vantage low-prop test) over the cone, never a copy of the rule; an **alert fill** that grows from the eye with the meter (meter x distance to the player). Overhead eyes (cameras) have no safe zone.

**Overlay priority (loop 1, "too many things going on").** Most important first: threat (a guard's stage icon and his cone, never covered), player, action prompt, last-seen label, route label, ghost tag, badge, room name. One floating text label at a time (highest rank, nearest to the player among equals). Interactable badges only within 3 tiles, or all while Tab is held, never on what the player stands on. Room names small and faint, the current room's hidden, the objective's room a little stronger. The alarm chip speaks the detection stage words (the same as the light meter, so they can't disagree; SPOTTED on a chase) and hides when calm and unaware; facility tiers keep ALERT and LOCKDOWN. The prompt card avoids the player and every guard with a stage icon. Fps box only in debug.

**2D info brought back (fix round 2).** Room labels on the floor, item and objective badges, padlocks on locked doors, LAST SEEN label, a per-guard coloured route ghost with a foot ring and leader line; "no guards in view" when Z finds none. Left out on purpose: door swing arcs, facing dot, halos, seen-by arcs, peek cones, exit chevrons. Last-seen ghosts look unreal (grey-blue, dotted), not like real people.

**Outlines.** A screen-space outline of fixed width (2 CSS px) in the role colour darkened 35%, no blur, no inner rim; the x-ray rim only for occluded bodies. Role colour lives in thin trims on the models (player green hood edge, guard red cap band), so the outline carries the role. Merged static props have no interactable outline (no mesh of their own); still open.

**Lamps.** Each pool lamp shows a small glowing ceiling stub (the full fixture would float over cut walls); the stub fades to about 25% where it covers a character. Lamp 3D reach equals the sim radius (forge `range` = slant distance to the radius ring), and a baked top-down occlusion mask keeps the area behind tall blockers dark, matching the sim's 2D light rule (systems/power-lights.md). The lamp-stub fade is the game's job and was still open at loop 1's end (B13).

**Start HUD and hints (loop 1; the strip replaced in loop 2, next section).** The start key strip is 4 short items in 2 rows (Z, click and wheel follow the 4 basics); on-screen hints for Z, click and wheel for the first 60 s, each dropping once used.

**Three.js-specific, do not carry over (notes only):**
- FXAA: the set renders into an sRGB RGBA8 target with a depth texture, then one FXAA pass to the canvas, always on (0.46 ms); the target is flagged XR so materials keep the canvas program variant. Another engine picks its own AA.
- Shader early-outs in the set's fragment patch: unseen-room pixels are discarded first (face normal from derivatives), and the lamp loop is skipped where the sim field is dark; only the 4 nearest lamps feed the set, re-ranked after 1.5 tiles. These are cost fixes for Three's forward lighting, not rules.
- Shader warm-up: `compileAsync` on the scene plus a warm group holding every material variant (75 programs, about 470 ms) so nothing compiles in play; never create and dispose a ShaderMaterial per frame (the cone shader was recompiling every frame).
- `material.clone()` drops `onBeforeCompile`, so patch registries live in a WeakMap, not userData; the body lift multiplies by the vertex colour on merged characters.
- Graphics tiers are render-scale caps (low = 1, native = device ratio); a non-integer resample (the old medium cap 1.25 on a 1.5 screen) blurred the picture. A future middle tier must cut shading, never resample.
- Headless Chromium can use the owner's 780M through ANGLE on OpenGL (`--headless=new --use-angle=gl --ignore-gpu-blocklist`, Playwright `ignoreDefaultArgs: ["--headless"]`); Vulkan picks the wrong GPU, SwiftShader is too noisy (+-15%) to rank passes.

## Built in the game: loop 2 (c1-l3, 2026-12-18)

Source: DESIGN.md "Loop 2 forge art fix landed", "Loop 2 sim fix landed", "Loop 2 fixer C"; `team/handoff/loop2-fixC.md`, `team/handoff/speed-set-b-retune.md` §10, `forge/critique/loop2-art-fixes.md`; code `iso/route-danger.ts`, `iso/click-path.ts`, `iso/follow-camera.ts`, `facing-rule.ts`, `bark-gate.ts`, `controls-table.ts`. Measured on the 780M. Numbers in numbers.md "3D view".

**Chase you can escape (sim).** The guard chases at about 91% of the player's run (3.1 against 3.44 m/s). Running on open floor gains about 0.3 m/s and loses the guard after 4.5-6.2 s; a dead end still gives at least 2 s. A player who freezes when spotted at 2 m has 0.85 s: speed cannot fix that, and a grab wind-up with a tell is an open design call (open-questions-3d.md). A chase re-plan must never walk the guard back to the centre of a tile he has already passed (systems/npc-brain.md).

**Click-to-move routes cost danger.** The route search weights each tile: a guard's body and the 8 tiles round it x20, tiles inside a cone the guard can actually see (the sim's sight step) x10, lit tiles (tile light averaged at or above the meter's dim-band edge, 0.4, i.e. the LIT band) x1.5. A path shortcut that crosses dearer tiles than the tile path it replaces is refused. Only observers the player can see right now (plus cameras) feed the costs. On its first tick and every 0.5 s the walk re-plans if its rest now crosses a cone or body ring, and checks the next 1.2 tiles for a body within 1 tile; if one is in the way (and the click was not next to him) it stops with "Guard in the way". The objective arrow follows the same weighted route and is labelled with its length. Result: guard contact in 5 free-play tries 4 -> 0 (4 of 5 still caught by sight in Lowell's lit room: a level matter, see the map pass).

**Fallback and locked doors.** When the click can't be reached: (1) if a closed door is on the way, stop at the door; (2) otherwise stand in at the nearest searched tile, only if it is within 2 tiles of the click and its path is at most 1.5x the straight line (or straight + 1 tile, whichever is more); (3) otherwise don't move, show the cross. A closed door is also the target when the open way round is over 8 tiles **and** over 2.5x the way through the door (c1-l3: the stacks' passage door, 30 tiles round through Lowell's room); the stop shows "Locked: opens 03:55" from the clock. A click on a wall or prop top resolves to the open floor in front of it, toward the camera; floor hidden behind a prop on screen is reached round it. An amber "near" ring marks a partial route; the cross shows only when nothing is reachable.

**Noise ring and near miss.** Each player step draws a faint floor ring at the sim's own hearing reach for that noise (source radius after the floor factor and its floor, times the listener range), so the ring can never disagree with what a guard hears. A near miss (a guard's meter rose to at least 34% and drained under 2% without a spot) shows a "Close call" cue.

**Camera settle.** At a stop the look-ahead is held and the follow tightens to 0.07 s, so the view settles in about 217 ms with no reversal; standing, the camera stays put. At the level clamp a moving camera moves only along the travel line (sideways slide 204 -> 10 px). No idle zoom-out in 3D (it read as drift); the Tab overview zoom still eases.

**Tap and turns.** From a standstill, a move key asking for a turn of 60 deg or more holds the step for 130 ms: let go inside that window and it was a tap, a turn in place with the standing turn clip (no 0.25-tile shuffle, no stop clip); still held, he walks (a held reversal moves at about 157 ms). Heading changes of 75 deg or more in one tick snap, so a 90 deg tap reaches the animation driver whole. Player turn clips only from 80 deg, at most 0.2 s; no stop clip after a move under 0.5 tile.

**One binding table.** The F1 list, the shell's controls table and the first-minute strip come from one table built from the real bindings: 6 basics (click to move, WASD, run, crouch, use, where to go), then "More". The strip is static for the first 60 s: "Click move · Shift run · C crouch (toggle) · E use". Right mouse stops the walk in 3D; steer (walk to cursor) is 2D only; the mouse never aims. Sneak stays a separate gait under "More" (merging it into crouch is a sim change, not done). The sneak hint shows only after the first SUSPICIOUS (was CURIOUS). Full list: ux.md.

**Bark gate.** Per guard: his first bark passes; a later one passes only if 3 s have passed since his last or it escalates (a higher class: calm < wary < alert). A sight claim ("I can see you") is cut below alert; a line that both claims and denies sight keeps neither. audio.md "Barks".

**HUD rules (loop 2).** No Subdue prompt on an alerted, spotting or chasing guard. Captions off by default on first boot (client side; the packages' default is still on). The clock timeline is one row (262 x 32 px). A lock tag "opens HH:MM" over a door on the clock.

**Forge art (loop 2).** Lamp stubs became small dark-ringed amber pendants on a rod; the player's hood is near-black with a 4 cm green trim; floors get a value field, contact shading, decals and box tones (art-direction.md "Loop 2", asset-inventory.md). Not yet visible in the dark: the game grade keeps only a little of a floor's albedo there (fixer D's job, not recorded yet).

## Performance budget (3D iso, browser)

Source: DESIGN.md "Performance headroom" (2026-12-17), `forge/README.md` "Scene performance and stealth contract", `forge/DECISIONS.md` tech fixer round 4.

- **70% frame rule (owner):** render takes at most about 70% of a 60 fps frame, about **11.5 ms on the owner's laptop GPU (AMD 780M)**, measured on full levels. The other 30% is kept for gameplay CPU (sim, LLM director, VFX, UI).
- **Per-view budget**, measured from the game camera at its target and at each room centre (worst view counts; the moon's shadow pass counts only the focus room plus 4 m): 250 main draws, 600 with shadows, 150k / 400k triangles, at most 2 shadow lights, and 8 lit non-shadow lights (the per-object light limit in Unity URP Forward and Godot Mobile).
- **Lower fallback tier** if the measured frame is over: about 175 main draws, 420 with shadows, 6 lit lights.
- **Measured on the 780M (2026-12-18, loop 1 fixer B, native 2160x1350, median of 3):** GPU total yard 6.55 ms, desk 8.16 ms, against the 11.5 ms rule; 0 frames over 25 ms. The cost is the set's own fragment shading (fill-bound); shadows (about 0.3 ms), overlays, outlines and characters are small. Before the fixes the night-look patch and the lamp mask cost about 5 ms each at full resolution. Still over target: the desk set pass 6.33 ms against 6 (next: a per-tile lamp list). Draws: the desk room went from 669 to about 405-450 with shadows after the forge character merge (player 12 to 2 primitives, guard 14 to 3).
- Earlier status (step 1, software GL): 274 draws with the shadow pass and 227k triangles on c1-l3; a stats corner (fps, draws, triangles, render CPU time, lit pool, shadow lights, bindings, focus room) shows in dev builds or with `?isostats`. The two full levels are still over the per-view limit (386/678 and 602/1190 against 250/600) and are set to report-only until the cut-away layout settles (tech fixer round 4).
- File size: core glTF uses normalised vertex colour and quantised rotations (about 26% smaller); full scenes about 13 MB each. A meshopt web copy waits for an owner install OK.

## Translation of every 2D-specific choice

| 2D choice | Why it exists in 2D | 3D translation |
|---|---|---|
| Top-down camera following the player, 12 m tall view | See the plan and the guards | Third-person shoulder camera or first-person view; keep a map screen |
| Tab overview of the whole level | Plan routes | Map screen with plan, pins, exits; optional tactical pre-mission view |
| Vision cones drawn on the floor | Show where guards look | No cones; head direction, body language, optional flashlights, meter over the head; optional "show cones" decal assist |
| Cones drawn only where the guard really sees (dark cut off) | Honest reach | Not needed if no cones; if the assist exists, keep the honest cut |
| Guards hidden behind walls and doors (option B) | Take information away | Natural occlusion |
| Last-seen ghost (round 3: keeps his last cone dashed, ages as it fades) | Memory of a hidden guard | Faded silhouette or marker in place |
| Footprints of unseen guards (round 3: prints with heading, in the guard colour, through walls) | Track a guard the view hides, without showing him | No natural equivalent: a first- or third-person player can't see the floor behind a wall. Options: drop it (sound and the map carry it), or keep it as a stylised assist (faint prints visible through walls, like an "instinct" view), or real prints only on the player's side of the wall (wet floor, dust) as level dressing |
| Torchlight moving under closed doors (round 3) | Hint a guard behind a door | Natural: the guard's real torch leaks through the door gap and under the door. Needs door gaps in the kit, a dynamic shadowed spotlight per guard, and enough darkness on the player's side to see it |
| Guard torch drawn at the cone's root (visual only) | Show where the cone starts and where he looks | A real torch; decide whether its light counts in the gameplay light grid (it would light the player) |
| Cone rim, dashed dark-range arc, wedge that fills with the meter | Read reach and danger at a glance | No cone by default; the meter over the head; the optional "show cones" decal keeps the same three parts |
| LAST SEEN mark where a guard thinks the player is (`suspect`) | Show the chase's belief | World-space marker or ghost of the player (a genre standard) |
| Figures about half a tile with role silhouettes (hood, cap brim, bag) | Read roles at 24 px | Rigged characters; keep the silhouettes as the role rule (hooded player, peaked cap and torch for guards, bag and strap for civilians) |
| Footstep pulses through walls | Hear without seeing | 3D audio (HRTF) plus optional x-ray pulse |
| Peek: 2 s reveal behind a closed door | Look before opening | Crack the door and look through the gap; or lean; or a keyhole/under-door view |
| Noise rings at the hearing reach | Show what is heard | Optional ripple decal; HUD loudness meter; honest audio |
| Light meter and DARK/DIM/LIT | Light is a rule | Keep the HUD meter (genre standard) |
| Dark overlay ("night" style) | Show hidden areas | Real darkness with a minimum ambient; readability tuning |
| Lamp icons editor-only | Plan view has no ceilings | Visible light fixtures |
| Walls as 0.125 m bands on a 1 m grid | Clean plan | Modular walls about 3 m tall on a grid; angled and curved pieces |
| Tile grid and tile paths | Simple pathing and data | Navmesh; the grid can stay as the level-data and sim grid |
| Disc collision | Simple top-down | Capsules |
| Tall vs low prop tags | 2D has no height | Real heights; keep the tags for sight and cover rules |
| Crouch behind a low prop hides from ground eyes | Rule without height | Keep the rule; model cover props about 1.0 m or more tall, crouch about 1.0 m |
| Overhead vantage for cameras and drones | Rule without height | Natural: they sit high |
| Characters as top-down figures with turning heads | Readable from above | Rigged humanoids with head IK |
| Walk cycle as a scale pulse | Top-down feet are invisible | Full locomotion animations |
| Detection arc over the head | Per-guard meter | World-space ring or bar (third person); screen-edge and crosshair indicators (first person) |
| Off-screen meter badges | Guards outside the view | Directional indicators |
| Speech bubbles | Words with wordless murmurs | Third person: world-space bubbles; first person: subtitles with speaker and direction |
| Prompt card beside the object | Point at a thing | World-space prompt or near-crosshair prompt; outline highlight |
| Interact by facing cone | No aim from above | First person: crosshair ray; third person: facing cone |
| Throw along the sight line, flat | No height | Physics arc with preview |
| Door swing arc | Show door state | Animated doors |
| Stairs and lifts as portal icons; floors drawn one at a time | One floor visible at a time | Real stair flights, landings, lift cars; several floors visible at once |
| Sound "below on screen" muffled highs | Fake elevation | Real elevation |
| Room labels as floor stencils | Wayfinding | Signs on doors and walls |
| Tab: a full-screen zoomed-out level with in-world labels (round 3) | Plan routes without a separate map | Map screen with the floor plan, labels and pins |
| Photo mode (F2: freeze, hide HUD, pan and zoom over the top-down plan) | Store stills and hero scenes from the gameplay view | A free-fly photo camera; standard in 3D. The 2D photo mode is a top-down diagram, so its stills do not carry over as 3D key art |
| Noise rings and last-seen ghosts removed on hard | Harder information | Same switch: no ripple decals or ghost markers on hard |
| Listen stance (hold still 1 s: room dips, guards rise; audio only) | Reward stillness with information | Carries over unchanged; stronger in first person |
| Glow as two translucent strokes (not a blur, for 1440p speed) | Canvas performance | Bloom on emissive materials |
| Contact shadows non-directional | Ground things | Ambient occlusion |
| 8-direction keyboard movement | Simple | Analog camera-relative movement (sim must accept heading plus speed) |
| Walk to cursor | Top-down convenience | Drop (first person) or optional click-to-move (third person) |
| Camera lean toward the cursor | See ahead | Free look |
| Integer 20 Hz deterministic sim | Replay, rewind, bots | Keep as a separate layer under the 3D view, or switch to snapshots |

## What gets easier in 3D

- Hiding information: occlusion is free; peeking, listening at doors and leaning feel natural. Torchlight under a door, a 2D trick in round 3, is simply true in 3D.
- Immersion and tension: darkness, sound, a guard walking past at eye level.
- Vertical spaces: stairs, vents, balconies, rooftops (chapters 2, 5) read naturally.
- Positional audio and elevation.
- Overhead observers: cameras and drones simply look down.
- Light as mood: real light, emissives and fog.

## What gets harder

- Readability: the 2D game's biggest strength (see every rule at a glance) is gone; the player must learn guard routes by watching, listening and the map screen. The round 3 hidden-guard tracks (footprints through walls) have no physical 3D equivalent and need an assist or a cut.
- Fairness of detection: players can't see the cone; the meter, head direction and sound must carry it.
- Darkness vs visibility: dark must hide the player from guards without blinding the player.
- Cover by tags vs real geometry: rays will see over low props unless the rule stays tag-based.
- Art cost: every prop, character, animation and environment needs a model; 2D icons were code-drawn.
- Animation cost: paired takedowns, drags, door interactions, NPC reactions.
- Level building: 3D blockout, lighting and dressing take several times the 2D effort; vertical levels multiply it.
- Camera: third-person cameras in tight offices clip walls; first person needs FOV and motion settings.
- Crowds (chapter 4): 20+ animated guests are a performance and art budget item.
- Determinism: 3D physics is float and non-deterministic; rewind, replays and solver bots need the separate sim.
- Throw aiming and movement skill raise the difficulty for some players.

## What becomes impossible (or must change)

- "See everything, puzzle style" (the version 1 visibility brief) cannot exist in first person; it only partly exists in third person through the map screen.
- The tactical "read the whole board" planning style of the 2D game; the closest substitute is a pre-mission plan view or a camera-feed terminal.
- The 2D look itself (flat plan diagram) as a 3D style; a 3D style must be chosen.
- Exact parity between rendered light and gameplay light, unless the renderer is driven from the light grid.

## First person vs third person, per system

| System | First person | Third person |
|---|---|---|
| Detection readability | Hardest: nothing behind you; rely on edge meters, stingers panned to the observer, sound | Close to 2D: camera shows around you; meters over heads |
| Peek | Natural (lean, crack the door) | Camera to the gap; also corner peeks from the camera (risk: camera sees round corners for free) |
| Hiding in containers | Strong (view through slats) | Good (camera behind the locker) |
| Cover and crouch | Must show the player's own exposure (light meter, a "visible" icon) | Body visible: you see if you stick out |
| Takedowns | Arms-only animations; simpler to make, less readable | Full-body paired animations; more readable, more costly |
| Dragging bodies | Arms-only; hard to see the body | Full-body drag; clear |
| Throwing | Easy to aim with a crosshair | Needs an aim mode |
| Hearing | Essential and immersive | Important |
| Map screen | Used often | Used less |
| Player character art | Arms, hands and gadgets only; full body only for mirrors, cutscenes, shadows | Full hero character with high polish and many animations |
| Motion sickness | Head bob, FOV and sensitivity settings needed | Less of a concern |
| Closest to the 2D game's fairness | Further | Closer |
| Asset cost for the player | Lower (arms rig) | Higher (full body) |
| Animation cost for NPC reactions | Same | Same |

Rough rule: third person keeps more of the 2D game's design intact (fairness, readability, takedown clarity); first person is cheaper for the player character and more immersive but needs stronger audio and HUD support.

## Isometric option (fixed camera)

Between today's top-down 2D and a free-camera 3D game there is a middle option: the same sim and map data under a fixed, tilted camera. Compared on Dead Hours (2026-12-17, `hub/looks/`):

| Look | Image | What it is |
|---|---|---|
| Today | `dh-today.png` | the current top-down view (photo mode) |
| Fake isometric | `dh-iso-2d.png` | the same map drawn on the 2D canvas with simple wall heights, game colours and room labels; no 3D assets |
| Fixed-camera 3D | `dh-iso-3d.png` | Three.js low-poly boxes, orthographic camera at 35 deg, walls cut low near the camera; real light pools and torch cones |

Earlier verdict (owner, 2026-12-15): isometric read as more confusing than top-down, mainly because tall walls hid the floor. Both new mocks cut walls low near the camera, which is what made isometric readable here; that rule must hold in any iso build.

**Decided 2026-12-17:** the owner retired 2D, and this fixed-camera, stylised low-poly option is now the target (see "Direction now" above). The forge style is chunky, KayKit-like cartoon (see art-direction.md).

Recommendation on record (research before the decision): if the game moves to 3D, the cheapest move that keeps the design is a **fixed-camera, stylised low-poly** look (orthographic or near-orthographic, cut-away walls). Why:

- The design survives almost whole: the plan-view readability, honest cones as floor decals, footprints and torchlight under doors, the Tab overview, peek reveals and the option-B information model all still work from above.
- Characters are seen small and from one angle, so S-tier variants on one shared body and library animation hold up; no first-person arms set and no close third-person hero polish.
- Input stays as today (8-direction and click-to-move); no camera collision in tight offices.
- The deterministic sim, bots, solver, rewind and par are untouched; only the renderer changes.
- Light stays readable gameplay: a fixed camera makes the "dark is a third of lit" rule easy to tune.

Rough cost tiers (planning assumptions, not quotes; artist-days of modelling and animation unless stated):

| Tier | Look | Rough cost | What it needs |
|---|---|---|---|
| 0 | Today, top-down 2D | none | already built |
| 1 | Fake isometric on the 2D canvas | renderer code only (agent work), no modelled assets | wall heights and cut-away, sorted drawing, a new prop look per icon; same data |
| 2 | Fixed-camera 3D, stylised low-poly | about 150-250 artist-days for the campaign (owner's estimate, `asset-packs.md`); free CC0 packs and clip libraries save about 30-50 of them; about 60-70% reachable by an agent scripting Blender, about 30-40% needs a human eye | the inventory's props, kits and characters at low poly, one shared rig, library plus custom stealth clips, VFX in code |
| 3 | Free-camera 3D (first or third person) | about 515-1055 artist-days in the inventory (adds lighting, dressing, UI, audio and VFX), more for a third-person hero | everything above at closer view, a hero body or an arms rig, full paired takedowns, camera and navmesh work, the 2D-to-3D translations in the tables above |

## Free-only 3D pipeline

Budget rule (owner, 2026-12-17): zero money for this game, now and for the 3D move. No paid asset packs, tools, services or subscriptions; free sources only plus our own work. So option A of `team/research/asset-packs.md` is the plan; its Synty, Unity-store and subscription options are out.

Tools (all free, run on the owner's laptop: AMD RX 6800M class, 12 GB, no CUDA, so most AI 3D models do not run locally):

- **Blender with Python (`bpy`) scripts**, optionally driven live through an MCP server: the agent models low-poly hard-surface props and modular kits, UVs them to one palette atlas, fits a Rigify rig with automatic weights, retargets clips and batch-exports glTF. Geometry Nodes for repeated kit parts (wall runs, shelving, cable trays).
- **Free and CC0 sources:** Kenney (furniture, factory, industrial), Quaternius (Universal Animation Library 1 and 2, modular people, furniture, city kit; UAL 1 and a SciFi kit already in `packs/art3d`), KayKit free tiers (furniture bits, 161 character animations), Poly Haven (props, textures, HDRI; some already in `packs/art3d`), Mixamo (free, royalty-free clips and auto-rig; not open source, no raw redistribution), single CC0 models from Poly Pizza (check each licence; many are CC-BY). A self-hosted asset search server with MCP can find CC0 parts.
- **Webcam mocap:** FreeMoCap (AGPL tool, the recorded motion is ours) for stealth moves the libraries lack; needs cleanup.
- **Organic props:** Stable Fast 3D on CPU (its remesher gives the nearest to game topology), then a scripted decimate and repaint. Blockout reference only otherwise.
- **VFX:** engine code (shaders, particles, decals).

Ceiling per asset kind (share of our inventory reachable at shipping quality without paying anyone, from `open-3d-tools.md` section 6):

| Asset kind | Agent + CC0 | Free AI adds | Needs a human | Why |
|---|---|---|---|---|
| Props (about 182 kinds) | 65-70% | about 10% | 20-25% | boxes, desks, racks, lockers, doors script well; organic and hero story props need an eye |
| Room kits (22) | 75-85% | 0-5% | 15-20% | grid walls and floors are code-shaped; readability from the camera and set pieces are judged by a person |
| Characters (72) | 45-55% (the S variants on CC0 bases) | 5-10% | 35-45% | base bodies and hero characters need deforming topology and appealing faces |
| Rig (one skeleton) | 70% | 5-10% | 20% | weight fixes at shoulders, hips, hands |
| Stealth animation (about 134 clips) | about 60% (scripted simple clips plus retargeted CC0 and Mixamo libraries) | 5-15% (webcam mocap) | 25-30% | paired takedowns, drag body, hide, and the timing that sells stealth |
| VFX (about 43) | 80-90% | 0% | 10-20% | code; a person tunes the feel |

Whole inventory: about 60-70% reachable by agent, CC0 and free tools; about 30-40% needs human artist time (the hero and base characters, the paired stealth set, rig weights, a final style pass). Mixing packs needs one palette atlas, a shared shading pass and a scale check; budget about 10-20 days of integration. Free sources save about 30-50 of the 150-250 days (about 20%).

Rejected on licence or cost:

| Tool | Reason |
|---|---|
| Hunyuan3D-2 / 2.1, HY-Motion (Tencent) | community licences exclude the EU, UK and South Korea and bar using outputs outside the territory; also too large for this GPU |
| Text-to-motion trained on HumanML3D / AMASS / SMPL (MoMask, MDM, T2M-GPT, MotionGPT) | code is MIT but the data and body-model licences are research or non-commercial; reference only, never shipping data |
| Cascadeur | free plan is non-commercial and exports only its own format |
| Pixal3D | licence unclear (MIT on GitHub, a custom licence on the model card) |
| Synty packs and the Synty Pass, Unity-store stealth animation packs | paid (zero budget); the Pass also forbids new work after cancelling |
| TRELLIS.2, most image-to-3D | MIT but need NVIDIA 24 GB+; not runnable here (free online demos only) |
