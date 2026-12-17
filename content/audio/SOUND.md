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
| curious | `sight` | `sting.curious`: one soft tick (E6 and a click), like a pin dropping in the next room | 0.20 (3 s) |
| suspicious | `notice` | `sting.suspicious`: a double tick rising a minor third (A5, C6) | 0.42 (6 s) |
| alerting | `stage` (to: alerting) | `sting.alerting`: three tight pulses over a mid swell (440-490 Hz) | 0.66 (8 s) |
| spotted | `spot`, `disguise_blown` | `sting.spotted`: the signature cue, never gated: a bright D6/D#6 stab bending down, 800-3000 Hz, under 0.5 s | 0.90 (12 s) |
| caught | `caught` | `sting.caught`: the same clash, lower and sinking | 1.0 |
| (eyes off) | `lost_sight` | `sting.lost`: one muted neutral tick; he may still be hunting | none |
| (relief) | `state` to patrol/return from investigate, search, chase or detain, when no NPC still hunts or watches | `sting.relief`: a soft chest thump and an exhale | none |
| civilian | `witness` | `sting.witness`: a sharp intake of air and a high note | none |

**Never mask gameplay** (`rules.stingers`):
- A stage below the highest one held across all observers does not play.
- Each step up the ladder plays and cuts the lower sting still ringing. The 1.5 s gap only holds back a repeat or a step down; the same stage never repeats within 6 s.
- `spotted` is never gated (`neverGate`): one cue per spot, deduped within 0.25 s.
- Every stinger is under 0.7 s, except caught, which ends play anyway.
- Energy stays in 400 Hz to 2.6 kHz, above the stinger bus's 300 Hz high-pass (fix round 3: alerting and body lost 9-10 dB to it before), so steps and doors stay audible.
- Stingers duck only the music (-5 dB), never foley, sfx or ambience. The spot ducks ambience 4 dB for 1.5 s.
- Stingers are panned to the observer, so they also tell the player where the eyes are.

## Music: `prologue.harbour4`

The format is the same as `packs/audio/music/stealth.main.json`: D dorian, open fifths, 66 to 124 bpm with tension. Tension rises fast (0.7/s) and falls slowly (0.06/s), so it never flickers.

| Layer | Comes in | Role |
|---|---|---|
| night | always, fades under danger | Soft open-fifth pad, the loneliness |
| glass | calm only, gone by 0.4 | One FM bell note per bar |
| turn | curious (0.2) | Low swelling saw drone: a guard has turned |
| motif | 0.25-0.4 | The level's own figure, grown from its room tone (fix round 3, SI-6): the Prologue's flickering tube (a buzzing saw figure), Open Plan's printer shuttle (accented clicks), Dead Hours' server fans (a pulsing whoosh with the rack hum's octave) |
| pulse | alerting (0.66) | Heartbeat, with a mid tick for small speakers |
| bass, hit | spotted (0.9) | Driving bass ostinato and a hit; each level has its own bass timbre and hit |

The menu bed (`menu.night`) is its own piece: F lydian, 56 bpm, a soft pad and a sparse bell, 8-14 s rests, no tension layers.

From tension 0.3 to 0.66 the music bus rises up to +6 dB and the ambience dips up to -6 dB (`tensionMix`), so the chase sits clearly above the room.

## Mix

Bus levels in dB: ambience -14, music -16, foley -6, sfx -6, stinger -10, ui -10, voice -1, self -12. The master has +12 dB of makeup gain (`buses.master`, fix round 3) into a limiter (`limiter`: -3 dB threshold, ratio 20).

Spatial values for positional sounds:
- Reference distance 1.5 tiles, inverse rolloff, silent past 14 tiles, full pan at 8 tiles off-centre.
- Walls use the sim's own hearing damping: a closed door dulls to 2 kHz, a wall to 1.2 kHz, two walls to 500 Hz, and every wall's worth is 6 dB quieter.
- The room reverb send is taken after distance, the wall filter and the pan (fix round 3), so a far or walled sound's reverb is as far and as muffled as the sound.
- Below the player on screen: up to -6 dB above 2.5 kHz. With headphones, HRTF keeps half the stereo pan on top.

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
| `radio_check` (npc emits it on every answered check-in) | control calls (`radio.call.control`), then the guard answers 1.15 s later in his own voice (`radio.checkin`, `.b` or `.c`, never the same twice in a row) | [radio: control calls] |
| `radio_check` with `missed: true` (asked of npc, team/inbox/tech.md) | `radio.unanswered` at the downed guard: his radio calls twice, then silence | [radio: calls twice, no answer] |
| `guard_missing` | `radio.unanswered` at the missing guard (unless his check-in was just heard), then the partner's `radio.report.missing` | [radio: reports a partner missing] |
| `door_noticed` | `bark.door` (tongue click, low mutter) | [mutters at the open door] |
| `report` | guard: `bark.report` (hurried radio murmur); civilian (`npcAsset` civilian.basic): `bark.report.civ` | [hurried radio report] |
| `alarm_raised` | `bark.alarm` (radio key-up, urgent shout) | [shouts the alarm] |
| `peek` (player only) | `door.peek` (soft hinge creak) | [door edge creaks] |
| `mission_started` | `mission.start` (clock tick, soft low fifth) | none |

Rule extensions: `ifCalm` (the observer's last `stage` was unaware or curious; a `stage` event reads its own `from`), `ifHidden` (player in a hiding spot), `also` (extra cues fired with the rule, each through its own gate). Murmur layers take `highpassHz` for a radio voice.

Mix: every new bark has a cooldown. `rules.barks`: no two barks from one guard start within 1 s; a different bark waits up to 0.7 s (the chase shout right after a startle), the same bark or a longer wait is dropped. Reaction barks (not `state` or `chatter`) reach the host through `onBark`, which shows the caption as a bubble over the speaker.

Alarm tiers (`barkTiers`, from `alarm_level`): alert +1.5 semitones, rate x1.15, formant x1.03, gain x1.12; lockdown +3, x1.3, x1.06, x1.25.

Named voices (`characterVoices`, by story character id through the listener's `characterOf`): low and slow for the veterans (Marrow -6, Kestle -5, Teague -6 and lazy), quick and high for the nervous (Pike +5 at rate 1.35, Lowell +4, Merrin +6), civilians higher still (Noor +7, Mags +6, Bell +4 and slow, Quill +8). Characters who share a level sit at least 4 semitones apart. Generic NPCs keep the 5 `voiceProfiles`. The drone, handler and player have no voice.


## Fix round 3 (critic round 3, 2026-12-17)

- **Detection ladder (S3-1, SI-8).** See the stinger rules above: every step up is heard, `spotted` never gated. Bot replays (24 runs per map): spots gated 18/19 to 0/24 (Prologue) and 13/14 to 0/20 (Dead Hours); catches with an alerting, spotted or startle cue in the 3 s before: 4/15 to 13/21 (Prologue; the other 8 are catches at tick 300 with no sighting at all) and 1/8 to 13/14 (Dead Hours).
- **Startle (S3-2).** `ifCalm` now means "unaware or curious within `rules.barks.startleWindowSec` (1.5 s)", since the sim always passes through suspicious. 0 to 24 and 21 startles in the replays.
- **Bark priority (S3-13).** `rules.barks.priorityByEvent`: caught 4, reactions 3, check-in and state 2, chatter 1. A higher bark cuts the guard's lower one instead of waiting (`door_noticed` over the investigate bark: 1 to 21 and 35 plays). The chase shout may wait 1.1 s behind a startle (`maxWaitSec` on the rule). The hidden catch's grunt has no cooldown.
- **Thoughts (S3-14).** Sounds marked `thought` (bark.curious, bark.investigate, bark.standdown) are closed-mouth hums, never fitted to the bubble's words; the host reads the same flag for think bubbles.
- **Relief (S3-12, SI-22).** `lost_sight` is a neutral tick; `sting.relief` only when a guard goes back to his route from investigate, search, chase or detain and no NPC is still hunting or above curious (`ifAllCalm`).
- **Walls (S3-5, S3-6, S3-7, S3-8).** A walled guard step keeps a 200-600 Hz thud (`footsteps.guards.walled`) and dips the bed 6 dB within 6 tiles; `amb.air`'s rumble is 4 dB lower. Idle gain 0.32 to 0.6, the chair +20 dB, the sniff, cough and radio louder. `door.open` +8 dB with a 1-2 kHz handle and latch. `door.peek` is a 400-1200 Hz creak played unplaced (the player's own hand).
- **Small speakers (S3-4, SI-19).** Every recipe keeps at least 30 % of its energy above 250 Hz at 48 kHz (a test renders each one): heart, relief, the caught drone, takedowns, body drops, doors, the player's steps, the music pulse and hit gained a 400-900 Hz knock or tick, with each recipe's peak held within 2 dB of before.
- **Listen stance (SI-16).** `listen`: hold still 1 s (under 0.05 tiles of movement, read from the player's position) and the ambience dips 6 dB, the music 3 dB, and guard steps, idle sounds and barks come up 6 dB. Not while hidden or caught.
- **Cabinet (S3-24, SI-7).** `rules.hidden.light`: the voice bus is lowpassed to 1.8 kHz while hidden, no gain cut. With the heart beating, the ambience dips up to 10 dB and the music up to 12 dB as the guard closes.
- **Rooms (S3-16, SI-5).** New zone beds: `amb.lounge` (fridge cycle), `amb.restroom` (cistern hiss), `amb.lobby` (bright tall air), `amb.storage` (transformer whine). Point and zone ambience is now panned to its emitter.
- **Captions (S3-20).** A sound caption only for a play that reaches the player at gain 0.05 or more (`captions.minGain`; a heavy wall filter halves it).
- **Approach cue (SI-21, setting `approachCue`, off by default).** An unseen guard (walls or a closed door between) closing at 0.3 tiles/s or faster within 6 tiles plays `cue.approach` (two soft rising notes on the music bus), every 2.2 s at the edge down to 0.7 s close in.
- **Pile-ups (S3-22).** `radio_call` waits for `bark.chase` to end.
- **Preview (S3-17).** `preview.html` has a "Scenes: the game's own engine" panel running the bundled game engine (`node embed.mjs` after `tsc -b`): a guard past in the room and behind a wall, idle guards, doors and the peek, fitted speech and thought hums per character voice, the detection ladder to a catch, the cabinet with a guard closing in, the listen stance, the radio cycle, the approach cue, and each level's score with a tension slider. The older panels keep the page's own port, now with the same master makeup and limiter.

Deferred as proposals (size M or L): sound round corners through open doors (SI-2), a faint ripple at the wall for walled steps (SI-3, UX/art), per-guard boot kits (SI-1), per-door voices (S3-26), a prosody bank and idle humming (SI-9), the cabinet's close layer bypassing the muffle (SI-13), directional captions (SI-14), HRTF on loops (S3-15 rest), a "low" quality mode with mono reverbs and 16 voices (S3-23, SI-20), office-world UI cues (SI-18; the +12 dB master already lifts them to about -30 dBFS).

## c1-l3 Records Vault (2026-12-17)

The facility clock moves the people, so the clock is heard. Audio keys on the step ids of the level's `clock` block (mission spec 3b; agreed in team/inbox/levels.md). Clock events carry no position, so rules name a map entity with `atName` (the host's `entityNamed`, session.byName); a missing name plays flat.

| Event (match) | Sound | Where | Caption |
|---|---|---|---|
| `clock_warn` step=roll, shift, dock (any labelled step) | `clock.warn`: two soft ticks, ui bus | flat | none (the HUD strip pulses) |
| `clock_warn` step=lock | `vault.dial`: clockwork whirr and ticks, + `clock.warn` | door-vault | [the time-lock dial whirrs] |
| `clock_warn` step=van (04:09:30) | `van.start` (starter, the diesel catches), loop `van.idle` (key `van`), + `clock.warn` | exit-van | [the van engine turns over], [a van idles outside] |
| `clock_step` step=roll | `radio.rollcall`: base-station two-tone and static; each guard's call and answer follow as `radio_check` (unchanged) | guard-sable | [radio: roll call] |
| `clock_step` step=shift (03:55) | `clock.shift`: shift buzzer, a fire door bangs, boots up the stair | flat (basement-wide) | [shift buzzer; a door bangs, boots on the stair] |
| `clock_step` step=lock (04:00) | `vault.timelock` (ratchet, three bolts, steel ring) at the door + `vault.timelock.far` (dull knocks, flat) | door-vault + map-wide | [the vault lock clunks open] |
| `clock_step` step=lock, skipped (vault opened early) | `vault.timelock` at half gain | door-vault | none |
| `clock_step` step=override (the desk console, E5) | `vault.timelock` (the bolts draw early; no map-wide knock) | door-vault | none |
| `clock_step` step=cab (04:05) | `van.cab`: cab door slam | civ-driver | [a cab door slams] |
| `clock_step` step=van (04:10) | stop `van`, `van.pullaway` (rear doors, revs, gone), `gate.chain` 2.5 s later | exit-van, exit-gate | [the van pulls away], [the gate chain rattles loose] |
| `clock_step` step=dock | `dock.shutter`: motor whine, slats, slam | door-ramp-shutter | [the dock shutter rattles down and slams] |
| `clock_step` with `cue` | the sound of that id, when it exists (`playField`) | flat | its own |

Hidden steps (`sable-watch`, `sable-sign`, `lowell-desk`, `sable-missing`) make no sound of their own: their footsteps, barks and alarm already do. The vault lights coming on are `lights_switched`, the breaker is the fuse box cue.

**Room tone.** `levels.c1-l3.ambienceOff` drops `amb.air`; ambience entries may carry `levels` (only on those level ids). Beds: `amb.basement` (global on c1-l3: an air handler a floor away, a ducted breath, a rattling vane), `amb.stacks` (zone kind `stacks`: fluorescent runs at 120 Hz, a whole step above the office tubes' 100 Hz, dry paper air), `amb.vault` (zone kind `vault`: near silence, the time-lock movement ticking once a second), `amb.yard` (zone kind `yard`: wind under the canopy, far traffic, a loose sheet ticking). Rooms and surfaces: stacks tile 0.5 s, vault concrete 1.1 s, yard concrete 0.15 s, vehicle (the van the player starts in) raised 0.1 s.

**Score `chapter1.records-vault`.** E harmonic minor, 80-120 bpm (a narrow band: a clock does not race). Its motif is a pitched tick-tock escapement on root and fifth that ends on the raised seventh; the calm layer is an unpitched clock tick on the beat in place of the bell; the pad is root and minor third on a lowpassed square (the stacks' tubes), no fifth; the turn drone is a resonant square. Dead Hours was parted from the prologue in the same round (the critic heard them as one piece): 60-112 bpm, a hollow FM pad on root and minor third, an inharmonic two-note bell, a bandpassed square drone and a lopsided pulse.

**Voices.** Sable -2 (clipped, rate 1.08), Teague -6 (slow, a little breathy), Lowell +4 (quick), Osgood the driver -10, formant 0.84, rate 0.82 and a rasp: `characterVoices` entries take `breath`, added to every murmur's breath share.

**Small speakers.** The test now also renders the c1-l3 beds and the van idle loop (continuous voices) against the 30 % above 250 Hz rule.

**Preview.** Scenes: "c1-l3 clock: 03:50 to 04:10 (x30)" plays the clock in 40 s from the stacks: six roll calls, the shift, the dial and the lock, Teague taken down (his radio unanswered, Sable's report, the shutter), the cab, the van starting, idling and leaving, the gate.

## Fix round 4: the clock is heard (critic round 4, 2026-12-17)

The Records Vault's clock lives in the world now, not only in the HUD strip. Numbers are from offline renders through the game's own `WebAudioBackend`, 60 s live idle taps, and the scripted c1-l3 routes replayed through the director with live positions.

**One voice per clock step (AU4-1, AU4-I1).** Warnings: roll call = `radio.squelch` from Sable's cage; shift = `clock.buzzer.pre` (two short rings); lock = `vault.dial`; van = `van.rev`; stair = `stair.buzz` (mag lock powers up); passage-check = `torch.click` (Teague); cab = `idle.exhale` (Osgood finishes his cigarette). `sable-watch`, `sign-out` and `sheet` warn on the HUD strip only. `clock.warn` (now gain 0.6) backs up the three headline steps only, plus any unmapped labelled step.

**Headline steps own their moment (AU4-2).** Levels moved the roll call to 03:52:15 + every 3:00, so the shift (03:55), the lock (04:00), the cab (04:05) and the van warning (04:09:30) each have at least 5 real seconds clear. Rules with `after` hold their `also` cues back by the same wait, so a roll call's first call and its answer play after the net tone, never on it.

**Map-wide (AU4-3, AU4-7, AU4-I3, AU4-I8).**
- `tannoy.chime` (two-note chime and a wordless announcement, flat, volume 0.8) after the shift (+3.4 s), the lock (+2.6 s) and the van warning (+2.2 s). No caption of its own: the headline caption names it.
- Rule fields `maxTiles` (carry for one cue: the vault, the van, the gate, the stair 20-24 tiles) and `farFrom`/`farBelow`: a far layer plays flat, panned toward the entity, and crossfades with the placed sound (full where the placed one is out of earshot, gone where it reaches `farBelow`, default 0.2). Far layers: `vault.timelock.far`, `van.start.far`, `van.rev.far`, `van.pullaway.far`, `gate.chain.far`, `dock.shutter.far`, `stair.lock.far`.
- `at: "nearestGuard"`: the living guard nearest the player, other than the event's npc and missing. A missed roll call plays `radio.unanswered.handset` there, and `guard_missing` plays `radio.report.handset`.
- The console override plays the far knock at `console-vault` too, so the clever route hears its own payoff. Sable's urgent call (`radio.call.urgent`) plays on the `sheet` step, the roll call that finds the vault off his sheet (AU4-I7).
- Coverage, share of free c1-l3 tiles where the step is heard at gain 0.05 or more (placed or far): vault 04:00 23 % → 100 %, van pull-away 47 → 100, gate 37 → 100, shutter 69 → 100, van warning 47 → 100, lock warning 23 → 45, cab door 33 → 52, the time lock's tick vault + 2 tiles → 45 % (critic's own figures for placed-only: vault 16, van 32, gate 25, shutter 39, cab 29).

**Facility-time audio (AU4-5, AU4-8, AU4-I2, AU4-I9).** The listener gives `facilityTime()` (seconds since midnight; the web host reads `clockRunOf` + `facilitySeconds`). `levels.<id>.clock.loops` hold a loop while `from <= time < to` (with `endOn` step ids that end it for the run); `clock.marks` play once when the time passes `at`. A jump over 6 facility seconds (a checkpoint, the wait-it-out fast-forward) passes marks silently but sets the loops right. On c1-l3:
- `vault.tick` at `door-vault` (22 tiles, through walls: a 3.2 kHz tick, a 700 Hz tock, a 320 Hz thud) from 03:50 to 03:58; `vault.wheel` at 03:58; `vault.tick.fast` (tick-tock twice a second) to 03:59:58.5, then 0.5 s of silence before the clunk. The override or the lock ends it. `amb.vault` no longer ticks.
- `van.cabradio` at `van` from 04:05; `van.start` (+ far) at 04:08 and `van.idle` to 04:10; `van.rev` on the warning. The van loops follow `van`, and a loop whose entity is gone falls silent (it no longer plays flat).
- The score (`clockMusic`): from the lock and van warnings (`musicLock` rules, length from `inTicks`) the tempo locks to 60 bpm (one beat per real second = 3 facility seconds), the calm rests stop and the layers sit at tension 0.35 or more; it stops dead 0.5 s before the step and holds 1.5 s past it (AU4-I14).

**04:00 is one clunk (AU4-6, AU4-I16).** `door.unlocked` and `door.open` skip within 0.5 s of the clunk (`unlessRecent`). A `state` to curious within 2 s of `vault.timelock` plays `bark.satisfied` 0.8 s later (rule condition `ifRecent`). Rules take `caption` (headline captions carry the facility time: "04:00 · [the vault lock clunks open; the tannoy chimes]") and `captionHoldSec` (other captions held back for 3 s).

**Room tone (AU4-4, AU4-16, AU4-I10).** `amb.basement` rebuilt about 18 dB louder with its detail at 400-1200 Hz (duct rattle at 1 kHz, the vane at 1.8 kHz); `amb.yard` raised (wind) with its hiss kept low so cues read over it; `amb.lockers` for the locker room (zone kind lounge on c1-l3; `amb.lounge`'s fridge is off there). `levels.<id>.scatter`: one-shots at random spots of zone kinds or at named entities: `amb.pipe.knock` (corridors, offices), `amb.paper` (stacks), `amb.sump` (stair), `amb.lift.sigh` (`lift-service`). Ambience bus, 60 s idle at the spawn: c1-l3 -72.3 → -55.3 dBFS (harbour-4 -54.8, c1-l2 -52.6). Offline beds against harbour-4's office air (corridor, full range): basement -18.6 dB → -2.1 dB; on a laptop (2 × 300 Hz high-pass) -13.4 → +3.2 dB.

**Voices and habits (AU4-9, AU4-12, AU4-I5, AU4-I15).** `idle.byCharacter`: Osgood smokes (`idle.lighter`, `idle.exhale`, `idle.scuff`, keys). `habits`: Teague's coin (`habit.coin`, every 6-10 s, walking or standing, placed and walled). From the second roll call only the guard nearest the player answers aloud; the others squelch (`minRoll`, `ifNearestGuard`; a listener that cannot place guards plays every answer).

**Detection (AU4-13, AU4-I13).** `rules.stingers.collapseSec` 0.2: stages below spotted wait 0.2 s, so a ladder climbed in a blink plays only its top step. `caught` cancels the catching guard's bark still waiting (the chase shout); the hidden catch's grunt plays after.

**Mix and small speakers (AU4-11, AU4-15, AU4-17, AU4-18).** `vault.timelock.far` has a 1.1 kHz steel tock and a ring on the third bolt; `clock.shift` a 1.5 kHz rasp. (The round-4 laptop drops of 15 and 11 dB came from a render that bypassed the makeup gain; measured after the limiter they are 1.4 → 1.7 and -2.6 → -2.7 dB.) takedown.subdue, takedown.kill and sting.caught on the real Web Audio synth (48 kHz, 4th-order 250 Hz high-pass): 27.6 / 28.8 / 29.5 % → 41.5 / 43.9 / 35.7 %, every recipe now 30.5 % or more. Master makeup +12 → +18 dB with the limiter at -5 dB, 1 ms attack: the caught sting + drone + clunk pile-up peaks at -0.8 dBFS at full volume, no clipped samples. Output at idle about -31 to -33 dBFS (round 4: -38 to -40). Records Vault calm score: phrases 3-5 bars, rests 10-18 s (was 2-4 bars, 16-30 s).

**Preview.** Scenes: "c1-l3 clock: 03:50 to 04:10 (x30)" on the new roll-call times with the facility clock running; "c1-l3: the last minute before four (real time)" (hidden 6 tiles from the vault behind a wall: the second wheel, the dial, the score locking to the seconds, silence, the clunk); "c1-l3: the van yard from 04:04 (x10)"; "c1-l3: basement room tone (2 min)".

Deferred: level-owned chase layers (AU4-14, AU4-I12, size M); clock-tagged chatter lines (AU4-10, story picks the lines); sound through open portals (AU4-I4; far layers stand in); Lowell's fixer walk (AU4-I6); the breaker killing the tube hum (AU4-I11: the web host has no `isOn`, so `follows` never gates); a `vehicle` zone over the van (levels made the van an entity; `rooms.vehicle` is unused).
