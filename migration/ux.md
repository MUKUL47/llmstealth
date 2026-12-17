# UX: screens, flows, HUD, prompts, settings, accessibility, bindings

Source: `packs/ui/UI.md`, `packs/ui/PROMPTS.md`, `packs/ui/data/` (verbs.json, hud.json, strings.en.json), `game/packages/shell/src/` (screens, save.ts), `game/packages/input/src/bindings.ts`, `team/qa/ACCESSIBILITY.md`. Rulings: DESIGN.md 2026-12-17 (UX round 2, integration round 2, information model).

## Screens

| Screen | What it does |
|---|---|
| Title | Continue, New contract, Levels, Settings, Credits; map backdrop |
| Setup (one time) | On the first New contract: pick difficulty and Show all guards |
| Levels | Chapters with 3 levels each, stars, lock state; prologue first |
| Briefing | Paused pre-mission screen over the dimmed map: dossier card (ref, client, summary, dossier lines, fee and bonuses), Lantern's lines, objectives, a map still with the exits counted on "Count the exits". Space begins. |
| HUD | In play (below) |
| Pause | Tabs: Map (briefing map with a you-are-here mark, pins, exits), Briefing, Controls, Intel; resume, restart, settings, quit. Muffles the mix. |
| Document | Reader for story documents (paper style, clue row marked, Tally's aside); pauses. Minor pickups show a self-closing side card instead. |
| Caught | Who caught you and how ("Kestle saw you in the lit open plan (0.9 s)"), one tip; Rewind 10 s (Backspace) or Restart (Enter) |
| Debrief | Lantern's debrief lines, the receipt with the carbon the player turns over, the play-style line, stars as yes/no rows, score rows, time vs par, next contract |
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
| Captions | top centre | sound captions with direction (on by default); bark subtitles (off) |
| Toasts | top right | pickups, objective done |
| Keys strip | bottom right | full for 30 s, then shrinks to "F1 controls" |
| First-time tips | near the action | one line per action the first time (peek, sneak, crouch, takedown, throw, hide), stored once per save |
| Speech bubbles | over the speaker | thoughts dashed italic, speech solid |
| Off-screen meters | screen edge | fullest 4 observers |
| Timer, alarm tier | HUD | |

Style: paper-and-ink panels (the briefing's dossier look); high contrast mode uses solid black panels. HUD safe area: the camera can pull map edges past HUD bands.

## Prompts and verbs

Primary verb on interact (E, pad bottom), secondary on R (pad right/left), kill on R hold, shoot on the gadget key. With 3 or more verbs: hold R for a radial (game does not pause). Disabled verbs are shown only when the player can fix the reason in this level ("Needs manager keycard", "Get behind them", "They have seen you"). Hold verbs show a ring; verbs of 1.5 s or more show their time.

## Default bindings

| Action | Keyboard and mouse | Pad (standard layout) |
|---|---|---|
| Move | WASD or arrows | left stick (half tilt sneaks), d-pad |
| Aim and face | mouse | right stick |
| Walk to cursor | Space or right mouse | |
| Crouch | C (toggle) | left bumper, left stick press |
| Sneak | Alt or V | stick half tilt |
| Run | Shift | right bumper or right trigger |
| Interact / subdue (hold) | E | bottom face |
| Gadget / throw | F (or G) | top face |
| Kill (hold), secondary verb, peek | R | left face |
| Map / overview | Tab | select (left menu) |
| Pause | Esc or P | start (right menu) |
| Rewind (caught card) | Backspace | left bumper |
| Restart | Enter | left trigger |
| Cancel | Q | right face |
| Controls help | F1 | |
| Mute | M | (pause menu) |

Keys bind by physical position (works on AZERTY and Dvorak). One input maps to one action; rebinding moves it. Gamepad prompts use neutral shapes. The controls table is generated from the live bindings, so settings, pause, keys strip and demo never drift.

## Settings

| Tab | Options |
|---|---|
| Game | difficulty (Easy, Normal, Hard with one-line explanations) |
| Audio | master, music, sfx volumes; mute all; headphones (3D sound) |
| Controls | rebind keys and pad |
| Accessibility | text size (normal, large, larger); sound captions; bark subtitles; high-contrast HUD; detection colours (standard, colour-blind safe); show all guards; reduced motion (no sweeps, pulses or shake); crouch, run, sneak each hold or toggle |
| Display | fullscreen; UI scale 85-130% |
| Save data | export, import, reset settings, erase progress |

## Accessibility rules

Text at least 14 px; HUD text contrast at least 4.5:1; state never by colour alone (icon, word, pips; shapes for interactable classes); reduced motion honoured; captions on by default; colour-blind palette validated under protan, deutan and tritan; hiding is fair with sound off (footstep pulses are visual).

## 3D translation

| 2D concept | 3D version |
|---|---|
| Top-down overview on Tab | Map screen with the floor plan, pins and exits (third and first person). |
| Prompt card beside the object | World-space prompt anchored to the object (third person) or near the crosshair (first person). |
| Corner brackets on the target | Outline highlight on the faced object. |
| Briefing map still with counted exits | Same 2D map still (keep), or a 3D flyover of the building with exits marked. |
| Speech bubbles over heads | Third person: keep. First person: subtitles with speaker name and direction. |
| Walk to cursor | Third person only, optional. |
| Off-screen meters at the edge | Around the crosshair (first person) or screen edge (third person). |
| Light meter | Keep (core HUD in every 3D stealth game). |
| Settings | Add field of view, camera sensitivity, invert Y, motion blur, head bob, camera shake strength, subtitles size; first person adds a crosshair option. |
