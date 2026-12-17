# Openers, chapter 2: first slice (2026-12-17)

Source: team/missions/CAMPAIGN-BIBLE.md 3a.3b (catalogue) and 3a.5 (forge request). Sheet: `previews/_openers_ch2.png`. It shows every state as a close view and at the game camera's 80 and 55 px per metre (`node renderers/state-sheet.mjs <out.png> <ids...>`).

States use the current method: pivot nodes in `states` and colour swaps in `materialStates`. There are no per-state files. The one exception is `pickup.bottle.shards`, a `variantOf` because breaking changes the silhouette. Amber `lit.warn` marks an "active lure" state (jammed, ringing, called, boiling). The palette has no red lit slot, and red would clash with the guard's role colour.

## New states on existing props

| Asset | States | Readable change | Sockets added | Lure (catalogue) |
|---|---|---|---|---|
| printer.basic | idle, jammed | A crumpled sheet pivot pops up out of the lid. A bigger status bar and the LED turn amber. | `noise`; explicit body collider | `printer_jam` (O3) |
| dress.phone.desk | idle, ringing, offhook | Ringing: the line key turns amber. Offhook: the handset pivot lies on the desk beside the phone. | `use` (drop to floor), `noise` | `phone_ring` (O4) |
| lift.basic | closed, open, called | Called: the hall lantern above the doors and a landing strip on the cut stub turn amber, so the state reads with walls up or down. | `bell` | new row `lift_bell` (O10) |
| dress.lamp.desk | on, off, turned | Off: the bulb and a new up-facing glow on the shade vent go dark. Turned: the head pivot tips 70° forward. | `light_turned` (spot aimed across the room), `use` | new row `lamp_moved` (O14) |
| chair.office.hi | rest, turned | The seat swivels 90° on a `seat` pivot. The base stays put. | (sit note updated) | new row `chair_moved` (O32) |
| chair.basic | rest, turned | The whole chair turns 90° (`body` pivot). Added because it is the hi chair's play proxy, so the state shows in play. | none | `chair_moved` |

Generic change: `renderers/three-preview/viewer.html` now names groups and materials and has `renderStateTile`, which the new `renderers/state-sheet.mjs` uses. `engine/scene-cli.mjs` is untouched; it was only re-run so the scenes match the new assets.

## New chapter-2 assets (`tools/make-openers.mjs`)

| Asset | Class, tris | States | Hero and readable change | Sockets | Physics | Lure |
|---|---|---|---|---|---|---|
| sign.floor | prop, 150 | straight, crooked | Chunky yellow A-frame. Crooked: 40° off square and shoved aside. | `use`, `sight` | box on the `sign` pivot | new row `sign_crooked`, a sight cue (O11, c2-l1) |
| kettle.office | item, 298/300 | idle, boiling | White jug. Boiling: the lid pivot lifts and tilts, and the switch turns amber. | `use`, `noise`, `steam` (spout) | cylinder | new row `kettle_boil` (O5, c2-l2) |
| blinds.window | prop, 162 | open, shut | Headrail with a slat sheet. Shut: the `slats` pivot scales 10x down the glass. The floor light patch goes dark when shut. Placed at the same edge spot as `wall.window`. | `use`, `cord`, `light` | none (pass-through) | none: a sight blocker; by day it gates the window light (O15, c2-l2) |
| pickup.bottle | item, 150 | whole | Green long-neck with a lure-mint cap. | `use`, `noise` | cylinder | `bottle_smash` (O2) |
| pickup.bottle.shards | item, 122 | smashed (variantOf) | Wet patch, shards and the broken neck. A permanent trace. | same as the bottle | none | trace for `bottle_smash` |
| radio.portable | item, 228 | off, on | Brick-red set with a speaker grille and handle. On: the aerial pivot swings up and the top tuning window and front dial light warm. | `use`, `noise` (speaker) | box | `radio_on` (O6) |

Proportions come from 4 searches; the sources are in the header of `tools/make-openers.mjs`. The sign is about 24-25 in tall. The kettle is a 1.7 l jug, 23-27 cm tall. The radio is 234 x 122 x 82 mm. The bottle is a 330 ml long-neck, 209-227 mm. Pickups and small items are read-scaled about 1.15-1.3x, as `pickup.can` is.

## Known weak spots

- `dress.phone.desk` is 0.24 m wide, so at 55-80 px per metre its amber key is 2-3 px. Ringing will need the sound-ring effect or an icon in the game, not the model alone. Off-hook reads better.
- Desk lamp off: from above, the only cue is the small top glow. The game must also drop the lamp's point light, which is the real cue.
- Printer jam: the sheet is paper on off-white plastic, so it reads by shape, not colour.
- `blinds.window` shut uses a pivot `scale` state, because groups can't take a rest scale. The rest pose is the drawn-up stack. Engines must apply the state's scale.
- The phone and lamp have no `sig.*` badge. They are scatter dressing too, and a badge on every desk phone would lie. The game should mark the ones that work as openers.
- There is no steam-puff effect yet; only the `steam` socket exists.
- Not synced to the game's `public/forge` or the hub.

## Left for chapters 3-5

- **ch3:** `clock.alarm` (set, ringing; a 15 s face), `camera.wall` (sweep pivot; on, turned, off; lens LED), `gadget.noisemaker` (armed, ringing), `pickup.smoke` plus vfx `cloud.smoke`, `valve.steam` (closed, venting) plus vfx `vent.steam`.
- **ch4:** `tray.glasses` (full, taken), `bell.desk` (still, rung), `tv.wall` (off, on: screen glow plus a light socket), `curtain.drape` (open, drawn), `rig.sandbag` (rigged, dropped; rope socket).
- **ch5:** `generator.yard` (running, flooded), `floodlight.yard` (on, off), `jammer.mast` (planted, active), `bunk.cell` (empty, made, decoy), `hatch.deck` (shut, open).
- **Effects:** a steam puff for the kettle's `steam` socket.
- **Content:** new stimulus rows in content/design/distractions.json: `kettle_boil`, `lift_bell`, `sign_crooked`, `lamp_moved`, `chair_moved`. These are design data and outside the forge.
