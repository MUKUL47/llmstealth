# Sound plan: prologue, harbour-4 (v1)

This file covers the sound of the first mission ("Carbon Copy", map `game/maps/harbour-4.json`). The listener layer is `game/packages/audio` (`@llmstealth/audio`, see "Engine" at the end). The listener only reads bus events and world state and never changes the sim. Everything is synthesized in Web Audio (oscillators, noise buffers, biquad filters, gain envelopes, delay lines). There are no samples, downloads or licences.

- `sounds.json`: all the data (buses, mix rules, tension map, footsteps, room echo, event map, recipes, ambience loops, music).
- `preview.html`: a listening page with one button per recipe, an ambience toggle with a listener position, a cabinet (hidden) mix, footsteps by gait and surface, music with a tension slider, and a "guard turns" stage ramp. Open it straight from disk, or serve the folder. `node embed.mjs` copies `sounds.json` into the page after edits.

## Mood

From the mission brief: a late-night office, patient and a little lonely, with no menace until a guard turns. In practice:

- At tension 0 the ambience carries the night and the music is almost silent: a soft open fifth and one glass note per bar.
- Each detection stage adds one music layer. The player hears trouble build before any big stinger.
- The stub book is something you hold your breath for. Picking it up riffles thin pages and plays one quiet held tone, and the music ducks 8 dB for 2.5 s. There is no fanfare.

## Recipe format

The layer format is the one in `packs/audio/SOUNDS.md` (osc/noise layers, `env {a,d,s,hold,r}`, `filter` or a filter list, `repeat`, `am`, `fm`, ranges as `[min,max]`), so the existing `packs/audio/engine/synth.js` plays these recipes unchanged. This file adds three extensions:

| Field | Where | Meaning |
|---|---|---|
| `seed` | recipe | rng per play = `mulberry32(seed * 7919 + playIndex)`, so variation repeats exactly across runs. Presentation only, never in the sim hash. |
| `fx.echo {send, delay, feedback, lowpassHz, tailSec}` | recipe | Own feedback delay for one-off spaces (the stair release). |
| `lfo [{target: "gain", rate, depth, wave}]` | ambience voice | Amplitude wobble on a continuous loop. Two LFOs at unrelated rates give an irregular flicker. A square wave gates crackle. |

Ambience entries are continuous loops (`voices`, no envelope) with an `emitter`:
- `global`: scaled by `roomGain[zone.kind]`.
- `zone`: full inside the zone, fading over `fadeTiles` outside it.
- `point`: tile coordinates and a radius.

`follows` names an entity whose on/flicker state gates the loop.

## Ambience bed

| Id | What | Where | Recipe idea |
|---|---|---|---|
| `amb.air` | Air handling | Everywhere, quieter in the server room and nearly gone on the stair | Brown noise below 260 Hz, a slowly breathing pink band at 900 Hz, a faint 55 Hz duct rumble |
| `amb.tube.lamp-4` | Buzzing tube over the west desks | Point at lamp-4 (5.5, 6.5), 4 tiles; follows lamp-4 (`light.flicker: buzz`) | 100 Hz saw through a 200 Hz band, plus a 200 Hz sine and a thin 6 kHz whine; two LFOs (0.73 and 3.7 Hz) make it flutter, not pulse |
| `amb.tube.lamp-11` | Dying tube in storage | Point at lamp-11, 3.5 tiles (`flicker: dying`) | The same hum and a crackle, both gated by square LFOs |
| `amb.server` | Server hum, a semitone higher | Server zone, 3-tile fade through the open door | Saw at 105.95 Hz (100 x 2^(1/12)), its octave, a pink fan band at 1.6 kHz, a faint 7 kHz whine |
| `amb.stair` | The fire stair | Fire-stair zone, 2-tile fade | Cold low draught (brown noise below 180 Hz, slow swell), two narrow hollow-shaft resonances at 420 and 630 Hz |
| `amb.headphones` | Noor's headphones leaking a tinny beat | Point at civ-break, 2.5 tiles; follows Noor | A gated hi-pass tick at 4 Hz and a faint square note: the only sign of life on the floor |

The tube and the server sit a semitone apart on purpose. Walking from the west desks to the server room, the hum rubs and shifts, and the player can tell rooms apart with their eyes closed.

**Stair release** (`exit.release` on `exit_reached`): a cold push-bar clunk, a heavy door swing, a breath of stairwell air and a 3 s echo tail (230 ms delay, 0.55 feedback, lowpass 1.7 kHz). Music stops under it. `exit.denied` (no book yet) knocks the bar twice and plays a small falling tone.

## Player sounds: gait x surface

The sim has no footstep event. The listener counts the player's distance travelled, reading `actions.mode` (`sneak | walk | run`), and plays one step per stride:

| Gait | Stride (units) | At sim speed | Character |
|---|---|---|---|
| sneak | 141 | about 0.9 s per step | Rolled heel to toe, very soft |
| walk | 179 | about 0.29 s | Soft shoe |
| run | 243 | about 0.24 s | Hard step with a scuff |

Surface comes from `zone.kind`, through the art tokens' `floors.byRoom`. The same one-composer rule covers every surface: gait recipe + the surface's extra layers (scaled by `surfaceGain[gait]`) + the surface gain, pitch and post filter + the room echo send.

| Surface | Zones on harbour-4 | Adds |
|---|---|---|
| carpet | open plan, manager | Lowpass 900 Hz, quieter (x0.55), a soft fibre rustle |
| tile | corridor, hall, break room | A heel click above 3 kHz |
| raised | server | A hollow panel knock at about 230 Hz |
| concrete | storage, fire stair | Grit at about 1.8 kHz and an echo send (the stair adds 0.45 more) |

Guards use the same composer, 3 semitones lower and x1.15 louder, panned and attenuated by distance, out to 9 tiles (hearing reach). Hearing a patrol before you see it is part of the stealth. Gait reads from speed: under 250 units/s a cautious creep (`foot.sneak`), from 250 a walk, from 600 a run. Each guard has its own voice budget (2 voices, 0.12 s apart), below the player's steps in priority.

Where guard steps come from, in order:

1. The sim: `noise` with `source: "footstep.<gait>"` and `actor` = the NPC (shape below). Once one arrives for an NPC, movement-driven steps stop for it, so no step plays twice.
2. Until then, movement: the director reads `positionOf` for every NPC in `listener.npcs()` (and any NPC seen in an event) each tick and plays a step per stride travelled. Hosts without `positionOf` (the feel mock) call `audio.npcMoved(id, x, y, gait?)` each frame.

Event shape asked of senses/npc: `noise { x, y, source: "footstep.sneak|walk|run", actor: npcId, floor, level, radius, audience: "player", tick }`. `audience: "player"` tells hearing that other NPCs ignore it.

A step's total echo send (room plus surface) is capped at 0.08: above that the stairwell repeat reads as a second step.

## Interactions (event -> recipe)

| Event (payload match) | Recipe | Sound |
|---|---|---|
| `door_opened` | `door.open` | Latch, short air swing |
| `door_closed` | `door.close` | Swing, soft thud, latch |
| `door_locked` | `door.locked` | 3 or 4 handle rattles |
| `door_unlocked` | `door.unlocked` | Card reader chirps up, solenoid clack |
| `door_refused` | `door.refused` | Soft bump |
| `item_picked` item=stub-book | `item.pickup.book` | Page riffle and a held tone; ducks the music |
| `item_picked` kind=key | `item.pickup.keycard` | Plastic flick |
| `item_picked` (else) | `item.pickup` | Tick and a pocket rustle |
| `lights_switched` on / off | `lights.on` / `lights.off` | Rocker click; starter ticks and a hum that settles, or a hum that sags |
| `hid` / `unhid` | `cabinet.hide` / `cabinet.leave` | Steel ring and latch / latch and creak; inside, ambience, music, sfx and foley go through a 900 Hz lowpass at -3 dB |
| `interact` verb=read on terminal.basic | `terminal.read` | Key taps, one soft beep |
| `exit_reached` / `exit_denied` | `exit.release` / `exit.denied` | See above |
| `call` | `radio.call` | Key-up chirp and a burst of band-limited static |

## Detection stingers

Stages and events come from `content/design/DETECTION.md`:

| Stage | Bus event | Stinger | Music tension floor (hold) |
|---|---|---|---|
| curious | `sight` | `sting.curious`: one small high glint (E6, 0.16 s), like a pin dropping in the next room | 0.20 (3 s) |
| suspicious | `notice` | `sting.suspicious`: two soft notes a minor third apart, rising (D5, F5) | 0.42 (6 s) |
| alerting | `stage` (to: alerting) | `sting.alerting`: three tight rising pulses over a low D swell | 0.66 (8 s) |
| spotted | `spot`, `disguise_blown` | `sting.spotted`: a clashing D5/D#5 pair over a sub drop, under 0.6 s | 0.90 (12 s) |
| caught | `caught` | `sting.caught`: the same clash, lower and sinking | 1.0 |
| (relief) | `lost_sight` | `sting.lost`: one quiet falling note | none |
| civilian | `witness` | `sting.witness`: a sharp intake of air and a high note | none |

**Never mask gameplay** (`rules.stingers`):
- Only the highest stage across all observers plays.
- At least 1.5 s between any two stingers. The same stage never repeats within 6 s. Spots within 5 s merge, as in scoring.
- Every stinger is under 0.7 s, except caught, which ends play anyway.
- Tonal energy stays in 500 Hz to 2.6 kHz, above the footstep body (under 1 kHz) and below the tile clicks and tube whine, so steps and doors stay audible.
- Stingers duck only the music (-5 dB), never foley, sfx or ambience. The spot ducks ambience 4 dB for 1.5 s.
- Stingers are panned to the observer, so they also tell the player where the eyes are.

## Music: `prologue.harbour4`

The format is the same as `packs/audio/music/stealth.main.json`: D dorian, open fifths, 66 to 124 bpm with tension. Tension rises fast (0.7/s) and falls slowly (0.06/s), so it never flickers.

| Layer | Comes in | Role |
|---|---|---|
| night | always, fades under danger | Soft open-fifth pad, the loneliness |
| glass | calm only, gone by 0.4 | One FM bell note per bar |
| turn | curious (0.2) | Low swelling saw drone: a guard has turned |
| clock | suspicious (0.42) | Office-clock tick in quarter notes; the motif of the level, speeding up with tempo |
| pulse | alerting (0.66) | Heartbeat |
| bass, hit | spotted (0.9) | Driving bass ostinato and a low hit |

## Mix

Bus levels in dB: ambience -14, music -16, foley -6, sfx -6, stinger -10, ui -10, with a soft compressor on the master.

Spatial values for positional sounds:
- Reference distance 1.5 tiles, inverse rolloff, silent past 14 tiles, full pan at 8 tiles off-centre.
- A source in another zone with no open door between is lowpassed to 800 Hz and played 8 dB quieter.

## Engine: `@llmstealth/audio`

`createAudio(bus, sounds, listener)` subscribes to every bus event (`on("*")`), plays sound through Web Audio and never emits or writes anything, so it has no effect on the sim or its hash. The listener is read-only: `player()` position in units, plus optional `playerId`, `positionOf(entity)`, `zoneKindAt(p)`, `zoneIdAt(p)`, `occluded(p)`, `assetOf(entity)`, `isOn(name)`. It returns `{ settings({master, music, sfx, muted}), dispose(), director }`. The tab going hidden suspends the context; the first key or click unlocks it.

### Event table (`events`)

Each bus event name maps to a list of rules; the first rule whose `when` matches wins, so specific cases come before the fallback.

| Field | Meaning |
|---|---|
| `when` | Payload field equals a value, or is one of a list. `<field>Asset` compares the asset id of the entity in that field. |
| `who` | `player` or `other`, by payload `actor` / `npc` / `observer`. Skipped when the listener gives no player id. |
| `play` | Sound id to play once. |
| `at` | Payload field with the entity to place the sound at, `xy` for payload x,y, `none` for a flat cue. Without it, payload x,y is used when present. |
| `volume`, `cooldown`, `maxVoices`, `priority` | Override the sound's own values. Category priority: foley 3, sfx 5, bark 6, ui 7, stinger 8. |
| `stage` | Detection stage: feeds music tension (`tension.byStage`, held `holdSec`) and the stinger rules. |
| `footstep` | The sound is a gait recipe: the surface comes from `footsteps.surfaceByKind[zone kind]`. |
| `loop` + `key` | Start a loop sound once per key (`key` names a payload field, so `device` keys per device; else it is literal). |
| `stop` | Stop the loop with that key. |
| `mix`, `music` | `hidden.on/off`; `caught` pins tension at 1, `stop/won/failed` stop the music. |

Positional cues: inverse falloff from `rules.spatial.refTiles`, tapering to silence at `maxTiles`; pan by horizontal offset over `panWidthTiles`. A payload `muffled: true`, or the listener's `occluded(p)`, applies the occlusion lowpass and gain. Stingers and UI keep full gain and only pan. Voices: `rules.voices.max` in total; a full sound steals its own oldest voice, a full mix steals the lowest priority voice only for a higher-priority newcomer.

Loop sounds: `loop.every` replays the one-shot layers on a jittered interval (phone, printer, alarm clock, siren); `voices` are continuous ambience-style voices (radio, TV, coffee machine).

Music tension = the highest held stage, or `tension.alarm[level]` from `alarm_level`, or 1 after caught; it rises at `riseRate` and falls at `fallRate` per second.

### Mapped events

Footsteps (`noise` source `footstep.<gait>`), doors (open, close, locked, portal locked, unlocked, refused), pickups, NPC pocketing a throwable, light switch, fuse box cut and restore, dead switch, device armed, device loops (printer, phone, radio, alarm clock, TV, coffee machine) from `device_started` to `device_stopped`, throw and land (coin, can, bottle smash), hide and leave, terminal read, code learned, exit, takedown subdue and kill, body lift, drop and stow, shot (hit or miss), wake-up groan, guard barks on `state` (curious, investigate, search, chase or detain, search stand-down, civilian flee), guard footsteps, the detection stingers, body found, camera call, radio call, caught, alarm up, siren loop and stand-down, lockdown slam and release, objective done, mission won and failed.

Ducks (`rules.duck`): spot and caught duck the ambience; caught, lockdown and the stub book duck the music; an alert or lockdown ducks the ambience 6 dB as the siren comes in.

Barks are a wordless murmur voice (`murmur` layer: a buzz plus breath per syllable through two vowel formants, under a lowpass), one rhythm and contour per state, a new variant every play, and a pitch fixed per guard (`voiceSemis(entity)`, -3..+3 semitones). Each bark has a `caption` that says what it is ("[a puzzled hm?]", "[shouts]"), never quoted words. A guard leaving a search sighs (`bark.standdown`).

One caught moment gives one cue: after `caught`, a second `caught` and `mission_failed` stay silent (the failed cue still stops the music). Stage stingers raise the music only when their `target` is the player.

Extra cues: `heart.beat` while the player is hidden and a guard is within 2 tiles; `sting.relief` (thump, exhale) on `near_miss` (client emits it when a meter drains from above 80% without a spot).

Engine handle: `reset()` starts a new run in the same engine (loops, voices, stage holds, caught, music, voice gate); `npcMoved()` as above; `opts.onCue` reports every positional sound played: x, y, `reachTiles` (audio reach), `hearTiles` (gameplay radius from the event's `radius` or `soundRadius`, 0 when no NPC hears it), `muffled`, `actor`, `source`. Rings are drawn at `hearTiles` only, so what looks heard is heard; guard steps (audience player) get 0: edge ping, no ring.

Not covered yet: `zone_entered` and `read` (no producer), pip tick (no meter-pip event), per-chapter music variants and briefing cues (F18), muffled room tone behind closed doors (A34).

## Round 2 (critic round 2 fixes, 2026-12-17)

- **Walls muffle (S1).** The host gives `soundCost(a, b)`, the sim's own hearing damping. `rules.spatial.occlusion` maps it: under 100 (an open door) no filter; a closed door (384) 1.5 kHz; a wall (512) 800 Hz; two walls 350 Hz; `gainDb` (-6) per wall's worth. One-shots, loops, idle sounds and zone beds all use it.
- **Up and down (S16).** Sources below the player on screen get a -3 dB shelf above 4 kHz (`rules.spatial.vertical`). The `headphones` setting switches to HRTF panning (direction only; distance stays in the gain).
- **Rings (S10, S11).** Rules may name a hearing source (`hear: "door.open"`); the host answers `hearRadius`. A distraction rings from its `stimulus.soundRadius` (`ring: true`). Every ring cue carries `reachRadii`: 32 rays, the furthest point where radius minus damping still covers the distance.
- **Idle sounds (S2).** `idle`: an NPC standing still makes a sniff, cough, keys, radio squelch (guards) or chair, typing, mug (civilians) every 5 to 12 s, 10 dB under a step. Walkers are heard by their steps.
- **Footsteps (S3, S13, S15).** Guard boots add a heel tick and leather layer at 1 to 3 kHz (`footsteps.guards.layers`), played outside the carpet filter. A guard step within 6 tiles dips the ambience 3 dB and the player's own steps 3 dB. The player's steps sit on the `self` bus (-12 dB). Crouch-walking plays a soft cloth shuffle on the client (`crouch`), with no ring. The air bed is high-passed at 120 Hz and its rumble is 6 dB lower.
- **Voices (S4, S5, S6, S17).** Barks are about 17 dB louder (layers x4, `voice` bus at -1 dB against sfx -6), and dip the ambience 3 dB. A bark's murmur has one syllable per word of its bubble line, capped at 2.5 s (`murmurFit`); the host gives the line through `lineFor`. Idle chatter plays `bark.calm` from the `chatter` event. Each NPC in a level gets the next `voiceProfiles` entry (pitch, formant, rate), at least 4 semitones apart.
- **Ambience from the map (S7, S20).** Templates, not coordinates: `light` (one loop per lamp whose flicker is listed, off when the lamp is), `tagged` (one loop per NPC with the trait, following it while it is up), `zone` by `zoneKind` with a distance fade over `fadeTiles` heard through the damping.
- **Caught, pile-ups (S8, S9).** On caught the music fades over 1.5 s, the ambience holds at -10 dB and `drone.caught` comes in. A spot stinger still ringing when the catch lands is cut. Ducks keep the deepest live duck. `radio.call` waits 0.4 s; `mission.won` waits for `exit.release` (`after`); `objective.done` is skipped right after the book or keycard (`unlessRecent`).
- **Music (S18).** `levels.<id>.music` picks the track (prologue D dorian, Open Plan A aeolian with a triangle lead, Dead Hours C phrygian with a hollow FM lead, a menu bed). Below tension 0.15 the music plays 3 to 5 bar phrases with 20 to 40 s of silence between them (`music.*.calm`).
- **Rooms (S19).** Each zone kind has a generated reverb (`rooms.<kind>.reverbSec`: office 0.25 s to stairwell 1.8 s) instead of the 210 ms slapback.
- **Stingers (S23).** The stinger bus is high-passed at 300 Hz; `sting.caught` keeps its sub on the sfx bus.
- **Other.** Pause muffles the mix (600 Hz, -8 dB) and stops the director's clock (S21). A rewind keeps the engine and the score, plays `ui.rewind` and seeds tension from the replayed guards (S25). Menu cues `ui.*`, `paper.open` on `read` (S22). Sound captions come from each sound's `caption`, sent for sounds someone else made, and for a thrown item's landing (S26). The hidden mix applies `gainDb` (S27). The heartbeat speeds from 70 to 120 bpm and gains 4 dB as a guard closes from 2 tiles to 0.5 (S28). The subdue hold is a 1.5 s struggle that ends in the slump (S24).

## Round 3: guard reactions (2026-12-17)

All barks stay wordless murmurs; the words live in bubbles and captions.

| Event | Sound | Caption |
|---|---|---|
| `stage` from unaware/curious to alerting or spotted, `spot` while the observer was calm | `bark.startle` (caught breath, one rising "huh!"), with the stinger, never in its place | [a startled huh!] |
| `lost_track` | `bark.losttrack` (falls, then lifts at the end) | [puzzled mutter] |
| `hide_seen` | `bark.grunt` | [a knowing grunt] |
| `caught` while the player is hidden | `cabinet.yank` at the player, `bark.grunt` 0.18 s later, the hidden muffle lifts, then the caught sting | [cabinet door yanked open] |
| `radio_check` (asked of npc, not emitted yet) | `radio.checkin`: chirp, relaxed murmur through a handset band (highpass 450, lowpass 2.6 kHz), static | [radio: routine check-in] |
| `guard_missing` | `radio.unanswered`: two calls with open static after each, then silence | [radio: calls twice, no answer] |
| `door_noticed` | `bark.door` (tongue click, low mutter) | [mutters at the open door] |
| `report` | guard: `bark.report` (hurried radio murmur); civilian (`npcAsset` civilian.basic): `bark.report.civ` | [hurried radio report] |
| `alarm_raised` | `bark.alarm` (radio key-up, urgent shout) | [shouts the alarm] |
| `peek` (player only) | `door.peek` (soft hinge creak) | [door edge creaks] |
| `mission_started` | `mission.start` (clock tick, soft low fifth) | none |

Rule extensions: `ifCalm` (the observer's last `stage` was unaware or curious; a `stage` event reads its own `from`), `ifHidden` (player in a hiding spot), `also` (extra cues fired with the rule, each through its own gate). Murmur layers take `highpassHz` for a radio voice.

Mix: every new bark has a cooldown. `rules.barks`: no two barks from one guard start within 1 s; a different bark waits up to 0.7 s (the chase shout right after a startle), the same bark or a longer wait is dropped. Reaction barks (not `state` or `chatter`) reach the host through `onBark`, which shows the caption as a bubble over the speaker.

Alarm tiers (`barkTiers`, from `alarm_level`): alert +1.5 semitones, rate x1.15, formant x1.03, gain x1.12; lockdown +3, x1.3, x1.06, x1.25.

Named voices (`characterVoices`, by story character id through the listener's `characterOf`): low and slow for the veterans (Marrow -6, Kestle -5, Teague -6 and lazy), quick and high for the nervous (Pike +5 at rate 1.35, Lowell +4, Merrin +6), civilians higher still (Noor +7, Mags +6, Bell +4 and slow, Quill +8). Characters who share a level sit at least 4 semitones apart. Generic NPCs keep the 5 `voiceProfiles`. The drone, handler and player have no voice.

