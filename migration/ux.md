# UX: screens, flows, HUD, prompts, settings, accessibility, bindings

Source: `packs/ui/UI.md`, `packs/ui/PROMPTS.md`, `packs/ui/data/` (verbs.json, hud.json, strings.en.json), `game/packages/shell/src/` (screens, save.ts), `game/packages/input/src/bindings.ts`, `team/qa/ACCESSIBILITY.md`. Rulings: DESIGN.md 2026-12-17 (UX rounds 2 and 3, integration rounds 2 and 3, information model, art round 3 for Tab and photo mode).

## Screens

| Screen | What it does |
|---|---|
| Cold open (round 3) | The first launch skips the menu and goes straight into the prologue dossier; the title menu appears after the prologue (save field introSeen) |
| Title | Continue, New contract, Levels, Settings, Credits; map backdrop |
| Setup (one time) | On the first New contract: pick difficulty and Show all guards |
| Levels | Chapters with 3 levels each, stars, badges earned, lock state; prologue first |
| Briefing | Paused pre-mission screen over the dimmed map: dossier card (ref, client, summary, dossier lines, fee and bonuses), Lantern's lines, objectives, a map still with the exits counted on "Count the exits". Space begins. |
| HUD | In play (below) |
| Pause | Tabs: Map (briefing map with a you-are-here heading arrow, pins, exits; the only map panel since round 3), Briefing, Controls (the full keys list), Tips, Intel; resume, restart, settings, quit. Muffles the mix. |
| Document | Reader for story documents (paper style, clue row marked, Tally's aside); pauses. Minor pickups show a self-closing side card instead. |
| Caught | First replays the catch (frames recorded as drawn, round 3), then who caught you and how ("Kestle saw you in the lit open plan (0.9 s)"; after a chase over 2 s: "He never lost sight of you."), one tip; Rewind "Back to the last quiet moment (N s ago, M left)" (Backspace) or Restart (Enter) |
| Debrief | Lantern's debrief lines, the receipt with the carbon the player turns over (pencil column of earlier amounts, the uncounted line, an "assisted" stamp if any assist was on), the play-style line, stars as yes/no rows, "Noticed N", the per-level badges earned ("Never noticed", "On the count", "Before four" and others; also shown on the level select), score rows, time vs par (par shown only once the level was cleared before), next contract |
| Settings | Game, Audio, Controls, Accessibility, Display, Save data |
| Credits | Static |
| Planned | Loadout (gadget slots), map editor (parked) |

Flow: Title, Setup (first time), Briefing, play, then Caught (rewind or restart) or Debrief (next contract follows the play path, or retry, or levels). Esc or B always goes one step back; pause only from play.

## HUD

| Element | Where | Notes |
|---|---|---|
| Objective panel | top left | current objective, optional tag, "then leave" row; done, active, locked marks |
| Objective pin | in world plus screen edge arrow | diamond and distance; the required key is pinned too |
| Detection state | HUD | highest stage across observers seeing or latched on the player: icon, word, 3 pips; noise-raised meters show as "N guards investigating" |
| Light meter | HUD | DARK / DIM / LIT |
| Prompt card | next to the faced target | name in class colour, state word, keycap glyph, verb, HOLD tag or time, a hold ring filling over the verb's time; greyed rows with a lock and reason; corner brackets on the target |
| Captions | top centre | sound captions with direction (off by default in the 3D client since loop 2; the packages' default is still on); bark subtitles (off) |
| Toasts | top right | pickups, objective done |
| Keys | bottom right | round 3: no always-on keys list; since loop 2 (3D) a static first-minute strip "Click move · Shift run · C crouch (toggle) · E use" for 60 s, the rest in F1 and the pause Controls tab |
| First-time tips | near the action, dodging the player's screen position | one line per action the first time (peek, sneak, crouch, takedown, throw, hide), stored once per save; shown only when calm (nobody above curious, no alarm, no overlay, Tab not held, the player moved in the last 2 s); a Tips page in pause |
| Speech bubbles | over the speaker | thoughts dashed italic, speech solid |
| Off-screen meters | screen edge | fullest 4 observers |
| Alarm strip (round 3) | HUD, always visible | tier word, countdown with a draining bar, and the next thing to do ("Marrow is after you: break his line of sight", "Doors locked, exits watched", "N guards searching") |
| LAST SEEN mark | in world | where a guard who lost track thinks you are (`suspect`); not on hard |
| Lantern strip | own strip | prologue radio cards (tips as story) |
| Toast "Not yet: <objective>" | top right | an exit used too early (`objective_blocked`) |
| Room chip | | 1.5 s on entering a room, queued under a shown caption |
| Clock time card (c1-l3, only in levels with a clock) | top centre | the facility time, then the next labelled steps with times ("Roll call 03:52:15 · Shift change 03:55"); a step inside its warning gets an accent underline and a pulsing time; at most the time plus 3 steps; one of the 4 text groups, ranked after the alarm strip and before captions; hidden during the catch replay |
| Map pins from leads | in world and on the Tab view | reading an opportunity note pins its device with a label (e.g. "Machine 2", "Stacks breaker") |

**Iso view HUD rules (loop 1, 2026-12-18; `game/apps/web/src/iso/overlay-rules.ts`):**

- Overlay priority, most important first: threat (stage icon and cone, never covered), player, prompt, last-seen label, route label, ghost tag, badge, room name. One floating text label at a time.
- Badges within 3 tiles or all on Tab; none on what the player stands on.
- Room names 0.36 m at alpha 0.26; the player's own room hidden; the objective's room 0.5.
- Alarm chip: the detection stage words (CURIOUS, SUSPICIOUS, ALERTING; SPOTTED on a chase), hidden when calm and unaware; facility tiers keep ALERT and LOCKDOWN. One alert vocabulary with the light meter.
- The prompt card avoids the player and every guard with a stage icon.
- Spotted beat: slow-down, nudge, edge "!" toward off-screen spotters, a bigger "!" (2d-to-3d.md).
- Fps and stats box only with `?isostats` or `?perf`.

**Iso view HUD rules (loop 2, 2026-12-18; `team/handoff/loop2-fixC.md`):**

- **No Subdue on a guard who has noticed:** the Subdue prompt is not offered on an alerted, spotting or chasing guard.
- **Click feedback:** an amber "near" ring for a partial route; the "Can't reach" cross only when nothing is reachable; short text notes at the player ("Guard in the way", "Locked: opens 03:55").
- **Lock tags:** a door that the facility clock opens carries a tag "opens HH:MM".
- **Objective arrow:** follows the danger-weighted route's exit from the screen (not the straight line), labelled with the route length.
- **Noise ring and near miss:** a faint floor ring per player step at the sim's hearing reach; a "Close call" cue when a guard's meter rose to 34% or more and drained without a spot (systems/hearing.md).
- **Clock timeline:** one row (262 x 32 px), was 2.
- **Sneak hint:** only after the first SUSPICIOUS (was CURIOUS).
- **Captions:** off by default on first boot in the client.

Style: paper-and-ink panels (the briefing's dossier look); high contrast mode uses solid black panels. HUD safe area: the camera can pull map edges past HUD bands. At most 4 text items on screen at once, in priority order (round 3). The prompt card sits on the far side of the target from the player; identical bubbles within 1 m merge.

Tab (round 3): a full-screen zoomed-out level with in-world labels and pins and nothing over it; every DOM panel and the canvas cards hide. Since the cleanup round it also lists the leads read so far (one line per opportunity note), drawn in the world with a screen clamp. Photo mode (F2): freezes the run, hides HUD and arcs, WASD pans, the wheel zooms.

## Prompts and verbs

Primary verb on interact (E, pad bottom), secondary on R (pad right/left), kill on R hold, shoot on the gadget key. With 3 or more verbs: hold R for a radial (game does not pause). Disabled verbs are shown only when the player can fix the reason in this level ("Needs manager keycard", "Get behind them", "They have seen you"). Hold verbs show a ring; verbs of 1.5 s or more show their time.

## Default bindings

| Action | Keyboard and mouse | Pad (standard layout) |
|---|---|---|
| Move | WASD or arrows | left stick (half tilt sneaks), d-pad |
| Aim and face | mouse (2D only; in the iso game the mouse never sets facing: the body faces travel; no aim row in the 3D F1 list) | right stick (standing still) |
| Walk to cursor (2D debug view only since loop 2) | Space or right mouse | |
| Crouch | C (toggle) | left bumper, left stick press |
| Sneak | Alt or V | stick half tilt |
| Run | Shift | right bumper or right trigger |
| Interact / subdue (hold) | E | bottom face |
| Gadget / throw | F (or G) | top face |
| Kill (hold), secondary verb, peek | R | left face |
| Map / overview | Tab | select (left menu) |
| Photo mode | F2 | |
| Pause | Esc or P | start (right menu) |
| Rewind (caught card) | Backspace | right face (UX round 3) |
| Restart | Enter | left trigger |
| Wait it out, hidden (hold; clocked levels) | T | right stick press |
| Cancel / stop | Q; right mouse in the iso view (loop 2) | right face |
| Controls help | F1 | |
| Route ghost (hold; iso view only; time 0.3x) | Z | none yet (to do) |
| Move to the clicked floor (iso view; A* path, ring and dotted path) | left mouse; double-click runs | |
| Zoom (iso view, 0.7-2.6x) | mouse wheel | |
| Graphics tier (low / native) | Shift+F3 (saved); `?gfx=` | |
| Toggle the 2D debug view and the iso view | F3 | |
| Mute | M | (pause menu) |

Z, left click and wheel were added in 3D step 4 in the web client only and are still not in the input package's bindings (they live in the client table). Loop 1 history: on-screen hints for them for the first 60 s and a 2-row start strip; both replaced in loop 2 by the first-minute strip below. Crouch defaults to toggle since fix round 1 (old saves keep hold). No pad button for Z yet; no shell Settings entry for the graphics tier yet.

**One binding table (loop 2, 2026-12-18; `game/apps/web/src/controls-table.ts`).** The F1 list, the shell's controls table and the first-minute strip all come from one table built from the live bindings (the input package's bindings plus the client's own for click, Z, Tab, wheel and the like), so they cannot drift. 3D view, in order:

| Section | Row | Keys |
|---|---|---|
| basic | Move (double-click runs) | left mouse |
| basic | Move | WASD; pad stick |
| basic | Run | Shift |
| basic | Crouch | C |
| basic | Use (hold: peek, subdue) | E |
| basic | Where to go (hold) | Tab |
| More | Stop | Q, right mouse (3D only) |
| More | Sneak (quick, quiet) | Alt or V; pad stick half tilt |
| More | Kill from behind (hold) | R |
| More | Throw coin or can | F or G |
| More | Guard routes (hold) | Z (3D only) |
| More | Zoom | wheel (3D only) |
| More | Wait it out, hidden (hold) | T; pad right stick press |
| More | Pause; Rewind when caught; Mute; Photo mode; This list | Esc or P; Backspace; M; F2; F1 |
| 2D only | Walk to cursor | Space, right mouse |

First-minute strip: the rows walkTo, run, crouch, interact, shown static for the first 60 s as "Click move · Shift run · C crouch (toggle) · E use" (it replaced a rotating strip that never showed click or run). Sneak stays a separate gait (merging it into crouch would need a sim change; not done), moved under "More". The mouse never aims, so there is no aim row.

Keys bind by physical position (works on AZERTY and Dvorak). One input maps to one action; rebinding moves it. Gamepad prompts use neutral shapes. The controls table is generated from the live bindings, so settings, pause, keys strip and demo never drift.

## Settings

| Tab | Options |
|---|---|
| Game | difficulty (Easy, Normal, Hard with one-line explanations); Assist group: detection speed 50-150%, game speed 70-100%, rewinds keep stars (each stamps the receipt "assisted") |
| Audio | master, music, sfx volumes; mute all; headphones (3D sound); approach cue (off by default) |
| Controls | rebind keys and pad |
| Accessibility | text size (normal, large, larger); sound captions; bark subtitles; high-contrast HUD; detection colours (standard, colour-blind safe); show all guards; reduced motion (no sweeps, pulses or shake); crouch, run, sneak each hold or toggle |
| Display | fullscreen; UI scale 85-130% |
| Save data | export, import, reset settings, erase progress |

## Accessibility rules

Text at least 14 px; HUD text contrast at least 4.5:1; state never by colour alone (icon, word, pips; shapes for interactable classes); reduced motion honoured; captions on by default in the packages (the 3D client starts with them off since loop 2); colour-blind palette validated under protan, deutan and tritan; hiding is fair with sound off (footstep pulses are visual).

## 3D translation

| 2D concept | 3D version |
|---|---|
| Top-down overview on Tab | Map screen with the floor plan, pins and exits (third and first person). |
| Prompt card beside the object | World-space prompt anchored to the object (third person) or near the crosshair (first person). |
| Corner brackets on the target | Outline highlight on the faced object. |
| Briefing map still with counted exits | Same 2D map still (keep), or a 3D flyover of the building with exits marked. |
| Alarm strip with countdown and next action | Same HUD element in either view. |
| Clock time card | Same HUD card; add in-world tells (a watch glance, wall clocks, PA, the dial). |
| Leads list and pins | Map-screen pins and a leads list; optional world-space pins. |
| Caught replay of drawn frames | A short replay camera of the last seconds (record transforms). |
| Tab as a full-screen zoomed-out level | Map screen; the in-world labels become map labels. |
| Photo mode | Free camera with HUD hidden; standard in 3D games. |
| Speech bubbles over heads | Third person: keep. First person: subtitles with speaker name and direction. |
| Walk to cursor | Iso and third person: click-to-move on an A* path with a marker (systems/movement-stances.md). |
| Off-screen meters at the edge | Around the crosshair (first person) or screen edge (third person). |
| Light meter | Keep (core HUD in every 3D stealth game). |
| Settings | Add field of view, camera sensitivity, invert Y, motion blur, head bob, camera shake strength, subtitles size; first person adds a crosshair option. |
