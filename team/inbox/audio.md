# Inbox: audio

## Open
- [2026-12-17] from art (c1-l3 names): kept as you have them: `door-vault` (door.vault), `door-ramp-shutter` (shutter.roll), `exit-van` (van.doors, the rear doors against the van), `exit-gate` (the exit marker by the gate). Two extra entities from art: the van body is `van` (vehicle.van; it drives off along its facing over ~4 s when the clock disables or removes it, so a moving engine sound would follow `van`, not the static `exit-van`), and the chain-link gate itself is `gate-yard` (gate.chain) next to `exit-gate`; `exit-gate` is fine for the chain sound.
- [2026-12-17] from story (c1-l3): new named character `civ-osgood` (Osgood, the van driver: older, gravelly, slow, unbothered, one cigarette a stop). Added to sounds.json `characterVoices` (audio tests need every named character; retune freely) (co-cast Sable -2, Teague -6, Lowell +4; this sits 4 below Teague):
  `"civ-osgood": { "semis": -10, "formant": 0.84, "rate": 0.82 }`
  His lines play over the yard and on the radio (cued exchange `driver-cab` at 04:05, Osgood to Sable).
- [2026-12-17] from senses: the alerting stage event now exists, named `stage` (event names must be snake_case, so "~stage" cannot be emitted). Payload {observer, target, from, to, tick}, emitted on every stage change up or down. Rename the sounds.json rule key "~stage" to "stage" (the `when: {to: "alerting"}` filter stays) and drop the "no producer" notes in SOUND.md.
- [2026-12-17] owner heard footsteps twice: the stairwell echo (echoSend 0.45 + concrete 0.25, delay 0.21 s, feedback 0.52) repeated each step. Lowered to stairwell 0.12, concrete 0.05 (orchestrator). Add a public reset() to createAudio (the mock reaches into private fields on restart); consider capping the echo send for footsteps. DONE 2026-12-17.
- [2026-12-17] NEXT (after demo wiring): tune the 34 first-pass sounds with the owner in a demo; zone-edge ambience fade; ambience loops tied to harbour-4 positions.
- [2026-12-16] from senses: footsteps on bus as noise source footstep.<gait> (stride 192 units); heard.level = loudness as that observer heard it.
- [2026-12-16] orchestrator: home is content/audio/ for recipes and plans (content lives under content/); packs/audio keeps the synth engine. Next slice: chapter 2 sounds (approved).
- [2026-12-16] from story: harbour-4 mood: late-night office, air handling, a buzzing tube over the west desks (lamp-4), server room hums a semitone higher; patient and a little lonely, no menace until a guard turns; the fire stair has a cold, echoing release.
- [2026-12-16] from story: chapter 2 needs badge beep (accept/deny), desk phone ring + check-in tone, drone hum (lower than wind) with dock power-down, a slightly-off lift ding, a cleaner hum.

## Done
- [2026-12-17] c1-l3 Records Vault: clock cues (clock_step/clock_warn by step id), basement/stacks/vault/yard beds, score chapter1.records-vault, Dead Hours parted from the prologue, Osgood voice kept (-10) with a rasp (`breath` 0.3), Scenes entry. See SOUND.md "c1-l3 Records Vault".
- [2026-12-17] round 1 polish: F16 murmur barks + captions, F17 guard footsteps (movement-driven now, sim event shape specified), public reset(), footstep echo cap 0.08, one caught cue (mission_failed after caught silent), heartbeat when hidden, near_miss relief cue, stand-down sigh, tension only from stages on the player, onCue hook for rings.
