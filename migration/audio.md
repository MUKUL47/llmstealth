# Audio

Source: `content/audio/SOUND.md`, `content/audio/sounds.json` (113 sounds, 15 ambience beds, 5 music tracks incl. the menu), `packs/audio/SOUNDS.md`, `packs/audio/manifest.json`, `game/packages/audio/src/`. Owner: sound is a core pillar; every new mechanic ships with its sound and a visual cue (2026-12-17). Voices stay wordless murmurs (2026-12-17). Round 3 audio rulings (DESIGN.md "Round 3 audio", "Audio round 3"; the owner judges by ear later).

## How it works

Everything is synthesised (oscillators, noise, filters, envelopes, delays); no samples or licences. The audio layer only listens to bus events and reads world state; it never changes the sim. Variation is seeded so it repeats across runs.

## Every sound and its trigger

| Group | Sounds | Trigger |
|---|---|---|
| Footsteps | foot.crouch (cloth shuffle), foot.sneak, foot.walk, foot.run | per stride, gait x surface (carpet, tile, raised, concrete/metal); guards 3 semitones lower, x1.15, with heel and leather layers |
| Doors | door.open, door.close, door.locked (rattle), door.unlocked (reader chirp, solenoid), door.refused (bump), door.peek (hinge creak) | door events, peek |
| Pickups | item.pickup, item.pickup.keycard, item.pickup.book (page riffle, held tone, music ducks 8 dB for 2.5 s) | item_picked |
| Lights and power | lights.on (starter ticks), lights.off (hum sags), power.cut, power.restore, switch.dead | lights_switched, power events, no_power |
| Devices (loops) | device.printer, device.phone, device.radio, device.alarm_clock, device.tv, device.coffee_machine, device.arm | device_started to device_stopped |
| Throw | throw.whoosh, coin.land, can.land, bottle.smash | thrown, landed |
| Hiding | cabinet.hide, cabinet.leave, cabinet.yank | hid, unhid, caught while hidden |
| Bodies and combat | takedown.subdue (1.5 s struggle, slump), takedown.kill, body.lift, body.drop, body.stow, npc.groan (wake), shot.fire, shot.hit | combat events |
| Terminal and paper | terminal.read, paper.open | read |
| Exit | exit.release (push bar, door swing, stair air, 3 s echo), exit.denied | exit events |
| Radio | radio.call, radio.call.control, radio.checkin (.b, .c), radio.unanswered, radio.report.missing | radio_call, radio_check (call and answer: control calls, the guard answers 1.15 s later in his own voice; with missed, his radio calls twice at the body, unanswered), guard_missing |
| Alarm | alarm.up, alarm.down, alarm.siren, lockdown.slam, lockdown.release | alarm_level, lockdown |
| Camera | camera.beep | camera_call |
| Stingers | sting.curious, sting.suspicious, sting.alerting, sting.spotted, sting.caught, sting.lost, sting.witness, sting.body, sting.relief | detection stages (a ladder: each step up cuts the lower one; `spotted` is one signature cue, never gated), lost_sight (a neutral tick), witness, body_found; relief only when every guard is calm again |
| Cues | cue.approach (optional: two soft rising notes as an unseen guard closes in; off by default) | |
| Heartbeat | heart.beat (70 to 120 bpm as a guard closes from 2 m to 0.5 m) | player hidden, guard within 2 m |
| Mission | mission.start, objective.done, mission.won, mission.failed, drone.caught | mission events, caught |
| Idle NPC | idle.sniff, idle.cough, idle.keys, idle.radio (guards); idle.chair, idle.keyboard, idle.mug (civilians) | standing NPC every 5-12 s, 10 dB under a step |
| UI | ui.move, ui.confirm, ui.back, ui.stamp, ui.tally, ui.code, ui.rewind | menus, rewind |
| Facility clock (c1-l3) | clock.warn (two soft ticks, ui bus), vault.dial (clockwork whirr), vault.timelock (ratchet, three bolts, steel ring) and vault.timelock.far (dull knocks, map-wide), clock.shift (shift buzzer, a fire door bangs, boots on the stair), radio.rollcall (base-station two-tone and static), van.start, van.idle (loop), van.cab (cab door slam), van.pullaway, gate.chain, dock.shutter (motor whine, slats, slam) | `clock_warn` and `clock_step` by step id (see below) |

## Clock cue map (c1-l3)

Audio keys on clock step ids. Clock events carry no position, so a rule names a map entity (`atName`); a missing name plays flat. A step with a `cue` plays that sound if it exists (`playField`).

| Event and step | Sound | Placed at | Caption |
|---|---|---|---|
| warn, any labelled step | clock.warn | flat | none (the HUD strip pulses) |
| warn `lock` (03:59:30) | vault.dial + clock.warn | the vault door | [the time-lock dial whirrs] |
| warn `van` (04:09:30) | van.start, then the van.idle loop | the van | [the van engine turns over], [a van idles outside] |
| `roll` | radio.rollcall, then each guard's call and answer as before | Sable | [radio: roll call] |
| `shift` (03:55) | clock.shift | flat, basement-wide | [shift buzzer; a door bangs, boots on the stair] |
| `lock` (04:00) | vault.timelock at the door + vault.timelock.far map-wide; half gain and no far knock if skipped | the vault door | [the vault lock clunks open] |
| `override` | vault.timelock (no map-wide knock) | the vault door | none |
| `cab` (04:05) | van.cab | Osgood | [a cab door slams] |
| `van` (04:10) | stop the idle, van.pullaway, gate.chain 2.5 s later | van exit, gate exit | [the van pulls away], [the gate chain rattles loose] |
| `dock` | dock.shutter | the ramp shutter | [the dock shutter rattles down and slams] |

Hidden steps (Sable's watch and signing, Lowell to the desk, Sable missing) make no sound of their own; footsteps, barks and the alarm cover them. The vault lights use the normal lights cue; the stacks breaker the fuse box cue.

## Barks (wordless murmurs)

Murmur voice: buzz plus breath through two vowel formants, one syllable per word of the bubble line (capped 2.5 s), one rhythm and contour per state, new variant per play, captioned ("[a puzzled hm?]", "[shouts]").

| Bark | When |
|---|---|
| bark.calm | idle chatter line |
| bark.curious, bark.investigate, bark.search, bark.chase, bark.standdown (sigh) | guard state changes |
| bark.startle ("huh!") | guard who was unaware or curious within 1.5 s jumps to alerting or spotted (with the stinger) |
| bark.losttrack | lost_track |
| bark.grunt | hide_seen, cabinet yank |
| bark.door | door noticed |
| bark.report, bark.report.civ | report |
| bark.alarm | alarm raised |
| bark.flee | civilian flees |

No guard barks twice within 1 s.

**Bark gate (3D client, loop 2, 2026-12-18; `bark-gate.ts`).** The player reads a guard's words at the moment he needs to know whether he was seen, so the words must never contradict the stage. Per guard, barks are classed calm / wary (curious to searching) / alert (spotted, chase, detain). His first bark passes; within 3 s of his last, a bark passes only if it escalates to a higher class. Below alert any sentence that claims sight ("I can see you", "there you are", "got you") is cut; a line with one sentence that claims sight and one that denies it keeps neither; a line with nothing left is not shown. The source line that broke this (Lowell, suspicious: "Who's there? I can see you. I can't see you.") was also rewritten to "Who's there? Come out where I can see you." Barks have priorities (caught 4, reactions 3, check-in and state 2, chatter 1): a higher bark cuts a lower one. Thought barks (curious, investigate, stand-down) are closed-mouth hums, not fitted to words. The cabinet lightly muffles guard voices (voice bus lowpass 1.8 kHz while hidden). Alarm tiers raise pitch and rate (alert +1.5 semitones x1.15; lockdown +3 x1.3). Named characters have their own voice (Marrow -6, Kestle -5, Sable -2 clipped x1.08, Teague -6 slow and breathy, Pike +5, Lowell +4 quick, Osgood -10 with formant 0.84, rate 0.82 and a rasp via the optional `breath` field, Merrin +6, Noor +7, Mags +6, Bell +4, Quill +8), at least 4 semitones apart within a level; generic NPCs use 5 profiles.

## Ambience

| Bed | Where |
|---|---|
| amb.air | everywhere, quieter in the server room and stair |
| amb.tube.buzz / amb.tube.dying | one loop per lamp with that flicker, off when the lamp is |
| amb.server | server zones, a semitone above the office tube (rooms tell apart by ear) |
| amb.stair | stairwell draught and shaft resonances |
| amb.headphones | follows Noor |
| amb.lounge, amb.restroom, amb.lobby, amb.storage (round 3) | per zone kind: fridge cycle, cistern hiss, bright tall air, transformer whine; zone ambience panned to its emitter |
| amb.basement (c1-l3, global; amb.air off there) | an air handler a floor away, a ducted breath, a rattling vane |
| amb.stacks (zone kind stacks) | fluorescent runs at 120 Hz (a whole step above the office tubes' 100 Hz), dry paper air |
| amb.vault (zone kind vault) | near silence, the time-lock movement ticking once a second |
| amb.yard (zone kind yard) | wind under the canopy, far traffic, a loose sheet ticking |

Rooms have generated reverb by zone kind (office 0.25 s to stairwell 1.8 s; c1-l3: stacks 0.5 s, vault 1.1 s, yard 0.15 s, the van 0.1 s). Ambience entries can be limited to level ids.

## Music

| Track | Key | Level |
|---|---|---|
| prologue.harbour4 | D dorian, 66-124 bpm | prologue |
| chapter1.open-plan | A aeolian, triangle lead | c1-l1 |
| chapter1.dead-hours | 60-112 bpm; hollow FM pad on root and minor third, an inharmonic two-note bell, a bandpassed square drone, a lopsided pulse (parted from the prologue's sound in the c1-l3 round) | c1-l2 |
| chapter1.records-vault | E harmonic minor, 80-120 bpm (a clock does not race); motif a pitched tick-tock escapement on root and fifth ending on the raised seventh; an unpitched clock tick replaces the calm bell; square pad (the stacks' tubes) | c1-l3 |
| menu.night | | menus |

Tension-layered: night pad (always), glass bell (calm only), turn drone (curious 0.2), a per-level motif grown from the level's room tone (0.25-0.4; round 3: the prologue's flickering tube, Open Plan's printer shuttle, Dead Hours' server fans), heartbeat pulse with a mid tick (alerting 0.66), bass and hit with a per-level timbre (spotted 0.9). From tension 0.3 to 0.66 the music rises up to +6 dB and the ambience dips up to -6 dB. Tension rises 0.7/s, falls 0.06/s. Below tension 0.15 the music plays 3-5 bar phrases with 20-40 s silences.

## Mix

Buses (dB): ambience -14, music -16, foley -6, sfx -6, stinger -10, ui -10, voice -1, player's own steps (self) -12; master +12 dB makeup into a limiter (-3 dB threshold, ratio 20), about 12 dB louder overall since round 3.

Small-speaker rule (round 3, tested): every recipe keeps at least 30% of its energy above 250 Hz, so heart, relief, takedowns, body drops, doors and steps carry on laptop speakers.

Listen stance (round 3): hold still 1 s and the ambience dips 6 dB, the music 3 dB, and guard steps, idles and barks rise 6 dB. Audio only, no x-ray; not while hidden or caught.

Stinger rules: only the highest stage plays; each step up cuts the lower one; the 1.5 s gap only holds back a repeat or a step down; same stage not within 6 s; `spotted` never gated; under 0.7 s; tonal energy 400 Hz to 2.6 kHz; duck music only (-5 dB); panned to the observer. Caught: music fades 1.5 s, ambience -10 dB, caught drone in. A guard step within 6 m dips ambience 3 dB. Pause muffles the mix (600 Hz, -8 dB). Hidden in a container: lowpass 900 Hz.

## Spatial and occlusion

- Reference distance 1.5 m, inverse rolloff, silent past 14 m, full pan at 8 m off-centre. Guard steps heard out to 9 m.
- Occlusion from the sim's own hearing damping: open door no filter; closed door lowpass 2 kHz; wall 1.2 kHz; two walls 500 Hz; -6 dB per wall's worth. A walled guard step keeps a 200-600 Hz thud and dips the bed 6 dB within 6 m. Room reverb is sent after distance, wall filter and pan, so a far or walled sound's reverb is as far and muffled.
- Sound captions only for sounds that reach the player at gain 0.05 or more.
- Below the player on screen: up to -6 dB above 2.5 kHz. Headphones setting: HRTF panning.
- Sound captions for non-speech sounds with a direction: on by default in the packages' settings, but the 3D client turns them off once per browser on first boot since loop 2 (2026-12-18); bark subtitles off by default.

## 3D translation

- The 2D game already does positional audio with occlusion from gameplay data; it maps directly to 3D (HRTF and real elevation become the default, not a setting).
- "Below on screen = muffled highs" is a 2D hack; drop it in 3D.
- Synthesised sounds may feel thin against detailed 3D visuals; budget for a sample pass (foley library) or a sound designer to rebuild the 113 recipes (see asset-inventory.md).
- The listen stance, call-and-answer radio and per-level motifs carry over unchanged; the approach cue matters more in first person.
- Deferred in 2D and natural in 3D: sound round corners through open doors (portal propagation), per-guard boot kits, per-door voices, HRTF on loops.
- Stingers panned to the observer become 3D-positioned stingers, which first person needs badly (eyes behind you).
- Reverb by zone kind becomes reverb zones or acoustic probes.
