# Audio

Source: `content/audio/SOUND.md`, `content/audio/sounds.json` (96 sounds, 7 ambience beds, 4 music tracks, 62 event rules), `packs/audio/SOUNDS.md`, `packs/audio/manifest.json`, `game/packages/audio/src/`. Owner: sound is a core pillar; every new mechanic ships with its sound and a visual cue (2026-12-17). Voices stay wordless murmurs (2026-12-17).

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
| Radio | radio.call, radio.checkin (handset band), radio.unanswered | radio_call, radio_check, guard_missing |
| Alarm | alarm.up, alarm.down, alarm.siren, lockdown.slam, lockdown.release | alarm_level, lockdown |
| Camera | camera.beep | camera_call |
| Stingers | sting.curious, sting.suspicious, sting.alerting, sting.spotted, sting.caught, sting.lost, sting.witness, sting.body, sting.relief | detection stages, lost_sight, witness, body_found, near_miss |
| Heartbeat | heart.beat (70 to 120 bpm as a guard closes from 2 m to 0.5 m) | player hidden, guard within 2 m |
| Mission | mission.start, objective.done, mission.won, mission.failed, drone.caught | mission events, caught |
| Idle NPC | idle.sniff, idle.cough, idle.keys, idle.radio (guards); idle.chair, idle.keyboard, idle.mug (civilians) | standing NPC every 5-12 s, 10 dB under a step |
| UI | ui.move, ui.confirm, ui.back, ui.stamp, ui.tally, ui.code, ui.rewind | menus, rewind |

## Barks (wordless murmurs)

Murmur voice: buzz plus breath through two vowel formants, one syllable per word of the bubble line (capped 2.5 s), one rhythm and contour per state, new variant per play, captioned ("[a puzzled hm?]", "[shouts]").

| Bark | When |
|---|---|
| bark.calm | idle chatter line |
| bark.curious, bark.investigate, bark.search, bark.chase, bark.standdown (sigh) | guard state changes |
| bark.startle ("huh!") | calm guard jumps to alerting or spotted (with the stinger) |
| bark.losttrack | lost_track |
| bark.grunt | hide_seen, cabinet yank |
| bark.door | door noticed |
| bark.report, bark.report.civ | report |
| bark.alarm | alarm raised |
| bark.flee | civilian flees |

No guard barks twice within 1 s. Alarm tiers raise pitch and rate (alert +1.5 semitones x1.15; lockdown +3 x1.3). Named characters have their own voice (Marrow -6, Kestle -5, Teague -6, Pike +5, Lowell +4, Merrin +6, Noor +7, Mags +6, Bell +4, Quill +8), at least 4 semitones apart within a level; generic NPCs use 5 profiles.

## Ambience

| Bed | Where |
|---|---|
| amb.air | everywhere, quieter in the server room and stair |
| amb.tube.buzz / amb.tube.dying | one loop per lamp with that flicker, off when the lamp is |
| amb.server | server zones, a semitone above the office tube (rooms tell apart by ear) |
| amb.stair | stairwell draught and shaft resonances |
| amb.headphones | follows Noor |

Rooms have generated reverb by zone kind (office 0.25 s to stairwell 1.8 s).

## Music

| Track | Key | Level |
|---|---|---|
| prologue.harbour4 | D dorian, 66-124 bpm | prologue |
| chapter1.open-plan | A aeolian, triangle lead | c1-l1 |
| chapter1.dead-hours | C phrygian, hollow FM lead | c1-l2 |
| menu.night | | menus |

Tension-layered: night pad (always), glass bell (calm only), turn drone (curious 0.2), clock tick (suspicious 0.42), heartbeat pulse (alerting 0.66), bass and hit (spotted 0.9). Tension rises 0.7/s, falls 0.06/s. Below tension 0.15 the music plays 3-5 bar phrases with 20-40 s silences.

## Mix

Buses (dB): ambience -14, music -16, foley -6, sfx -6, stinger -10, ui -10, voice -1, player's own steps (self) -12; soft master compressor.

Stinger rules: only the highest stage plays; at least 1.5 s between stingers; same stage not within 6 s; under 0.7 s; tonal energy 500 Hz to 2.6 kHz; duck music only (-5 dB); panned to the observer. Caught: music fades 1.5 s, ambience -10 dB, caught drone in. A guard step within 6 m dips ambience 3 dB. Pause muffles the mix (600 Hz, -8 dB). Hidden in a container: lowpass 900 Hz.

## Spatial and occlusion

- Reference distance 1.5 m, inverse rolloff, silent past 14 m, full pan at 8 m off-centre. Guard steps heard out to 9 m.
- Occlusion from the sim's own hearing damping: open door no filter; closed door lowpass 1.5 kHz; wall 800 Hz; two walls 350 Hz; -6 dB per wall's worth.
- Below the player on screen: -3 dB shelf above 4 kHz. Headphones setting: HRTF panning.
- Sound captions for non-speech sounds with a direction, on by default; bark subtitles off by default.

## 3D translation

- The 2D game already does positional audio with occlusion from gameplay data; it maps directly to 3D (HRTF and real elevation become the default, not a setting).
- "Below on screen = muffled highs" is a 2D hack; drop it in 3D.
- Synthesised sounds may feel thin against detailed 3D visuals; budget for a sample pass (foley library) or a sound designer to rebuild the 96 recipes (see asset-inventory.md).
- Stingers panned to the observer become 3D-positioned stingers, which first person needs badly (eyes behind you).
- Reverb by zone kind becomes reverb zones or acoustic probes.
