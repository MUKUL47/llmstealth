# Critic round 3: audio

Build: `game/apps/web/dist` built 2026-12-17 12:29 (newer than every audio source), copied to scratch and served on 127.0.0.1:8845. Headless Chromium with real keys, the gamepad blocked (`navigator.getGamepads = () => []`; the runs that depend on step counts were run again with it blocked). Levels: harbour-4 (Prologue, harbour-4b map), c1-l1, c1-l2.

I can't listen, so everything below is measured:
- **Live logs.** Every bus event and director outcome, every `backend.play` (gain, pan, lowpass, shelf, semitones, words, delay, bus, room), ducks, loops, music, captions, bubbles, the hidden and pause mix, every 100 ms.
- **Bus taps.** A ScriptProcessor on the master and each of the 8 buses (RMS and peak per 85 ms block).
- **Node counts.** AudioNode creation counts (CPU).
- **Offline renders** through the game's own `WebAudioBackend` in an OfflineAudioContext: peak, RMS, length, centroid, 7-band spectra, and per-band SNR against the logged ambience bed.
- **Bot replays.** 72 bot runs (3 maps × ghost/normal/reckless × 8 seeds) replayed through the real `AudioDirector` with a recording backend, plus 36 more for two follow-up counts.

Evidence (scratch): `/tmp/claude-1000/s/849064033906/scratchpad/a3/w/`. It holds:
- `walk-4.jsonl`: a real-time prologue route, caught.
- `soak-harbour-4.jsonl` with its `.taps.json` and `.nodes.json`: a 10-minute idle.
- `hide.jsonl`: cabinet and heartbeat.
- `inject.jsonl`: every reaction event injected.
- `rooms-*.jsonl`: every room of the 3 maps.
- `gaits.jsonl`, `rewind.jsonl`, `heard.jsonl`.
- Renders: `r-recipes.json` (every recipe), `r2-tests.json` (reverb, stinger high-pass and masking), `r-music.json` (each track at 4 tensions).
- Bot replays: `botaudio.mjs` and `botaudio2.mjs` output.

Shots: `shots/r3-audio-walk-end.png`, `shots/r3-audio-hide-caught.png`, `shots/r3-audio-heard.png`.

Items that need the owner's ears are marked **(ears)**.

## 1. Verdict

The plumbing is now a real sound system: walls muffle, voices differ, rooms reverb, the calm music breathes, the caught moment is clean.

The moments that decide a stealth game still fail by ear:
- The "you're seen" cue is gated away in 95 % of spots, and the startle never fires.
- A guard behind a wall is inaudible past about 4 tiles.
- The room reverb leaks every bark through the walls.
- The cues that carry the most tension (heartbeat, pulse, body thuds) live below 150 Hz, so laptop speakers drop them.

**Score: 5/10 (round 2: 4/10).** Thief and Mark of the Ninja never let the detection moment go silent, and a guard through a wall is always findable. Here the system is there, but the information isn't reliably audible.

## 2. Round-2 check

| R2 | Status | Evidence |
|---|---|---|
| S1 walls muffle nothing | **half** | <ul><li>The dry sound is muffled now. Logged lowpass 800, 1500, 430 and 350 Hz on guard steps, barks and idle sounds (`walk-4.jsonl`).</li><li>The room reverb is sent before the wall filter, so barks leak through walls unfiltered (S3-3).</li></ul> |
| S2 a posted guard is silent | **half** | <ul><li>75 idle sounds in 10 minutes (`soak`).</li><li>Masked past 2 to 3 tiles in the same room, and none get through a wall. The chair is -15 dB SNR even at 2 tiles (S3-6).</li></ul> |
| S3 steps are sub-bass under the air bed | **half** | <ul><li>Same room: the boot layer carries. Tile step SNR +17 dB at 4 tiles, +2 dB at 8 tiles.</li><li>Through a wall: -0.7 dB at 4 tiles, -5 dB at 6 tiles (S3-5).</li><li>Player steps are still 95 % below 150 Hz.</li></ul> |
| S4 barks 20 dB under a step | **fixed** | bark.curious +14 dB SNR at 4 tiles and +8 at 8 tiles; the startle +23 at 4 tiles (`r2-tests.json` T3). |
| S5 bubbles vs murmur, `{room}`, detain | **half** | <ul><li>Murmurs are fitted to the line: `w=7`, `w=10` in the logs, 0.2 s per word.</li><li>`{room}` is filled, and detain maps to the chase bark.</li><li>Thought bubbles now get a spoken 2 s murmur (S3-14).</li></ul> |
| S6 idle chatter mute | **fixed** | `bark.calm` played 28 times in 10 minutes (`soak`). |
| S7 ambience hard-coded to harbour-4 | **fixed** | <ul><li>Placed per map: `amb.tube.buzz@lamp-open-2` on c1-l1, `@lamp-electrical` on c1-l2.</li><li>The headphones loop only plays on the Prologue (`rooms-*.jsonl`).</li></ul> |
| S8 chase music under the caught card | **fixed** | <ul><li>caughtMix, a 1.5 s music fade, then `drone.caught` at +1.2 s (`walk-4` t=56097).</li><li>Small catch: the pause muffle lands about 1.2 s later, over the drone.</li></ul> |
| S9 cue pile-ups | **half** | <ul><li>Radio still lands inside the chase shout.</li><li>4 cues within 1.07 s on a sighting (S3-22).</li></ul> |
| S10 rings only for steps | **fixed** | door.open rings at 2.5 tiles with reach radii (`walk-4` cues). |
| S11 circle rings | **fixed (data)** | 32-ray `reachRadii` on step and door cues; the renderer draws `reach`. |
| S12 quiet rings hidden in the glyph | **not** | Still 0.36 / 0.54 tiles (`gaits.jsonl`). The drawing belongs to UX and art. |
| S13 crouch has no foley | **half** | Plays about every 1.1 s, but its best band SNR is +2.8 dB: barely audible. |
| S14 gaits sound alike | **half** | <ul><li>Run now has the same cadence as walk: 297 vs 298 ms (gamepad-blocked rerun).</li><li>Crouch 1.1 s.</li><li>Round 2 had run at 0.20 to 0.24 s, so run regressed.</li></ul> |
| S15 own steps mask guards | **fixed** | The `self` bus is at -12 dB, with a -3 dB dip under each guard step. |
| S16 no up/down cue | **half** | <ul><li>Speakers: north and south differ by 1.0 dB at 2.6 to 6 kHz and 2.8 dB at 6 to 11 kHz, with equal total level. That is not audible as a direction.</li><li>Loops and ambience get no shelf (S3-19).</li></ul> |
| S17 one voice for every guard | **fixed** | <ul><li>Kestle -5 st (formant 0.89, rate 0.85) against Brannock 0.</li><li>Marrow -6 against Pike +5.</li></ul> |
| S18 one music loop for every level | **half** | <ul><li>Calm phrases with rests work: 61 to 68 % of calm time is silent.</li><li>The three tracks are identical above calm, and the menu bed is the Prologue track (S3-9).</li></ul> |
| S19 slapback room | **half** | <ul><li>Convolution per zone kind works.</li><li>The send is pre-fader (S3-3).</li></ul> |
| S20 zone ambience cuts at the door | **fixed** | The server hum leaks to the hall at 0.115 and to manager at 0.063; the stair to the hall at 0.034. |
| S21 pause leaves audio running | **fixed** | `setPaused(true)` on the card; a 600 Hz, -8 dB muffle. |
| S22 menus silent | **fixed** | ui.confirm and ui.back play, and the menu bed plays. The UI cues are very quiet: ui.move -41.8 dBFS peak, ui.tally -49.5. |
| S23 stinger band | **regressed** | <ul><li>The 300 Hz bus high-pass strips 9.3 dB from `sting.alerting`, 10.2 dB from `sting.body` and 4.5 dB from `sting.spotted`. The recipes were never redesigned.</li><li>Alerting now peaks at -30.8 dBFS (S3-25).</li></ul> |
| S24 silent subdue | **fixed** | -5 dBFS peak, 1.46 s struggle. |
| S25 rewind resets the engine | **fixed** | <ul><li>One engine across a rewind.</li><li>`ui.rewind` plays, and caughtMix and hidden are reset (`rewind.jsonl`).</li></ul> |
| S26 captions off | **fixed, over-reports** | Sound captions are on by default. They fire for inaudible sounds (S3-20). |
| S27 hidden gain not applied | **fixed** | `applyBus` adds -3 dB. |
| S28 flat heartbeat | **fixed (logic)** | <ul><li>Gain 1.04 → 1.58, interval 800 → 500 ms as the guard closes (`hide.jsonl`).</li><li>98 % of its energy is below 150 Hz (S3-4).</li></ul> |

## 3. New findings

Severity: B = blocker, H = high, M = medium, L = low.

| id | finding | evidence | fix | sev | size | class |
|---|---|---|---|---|---|---|
| S3-1 | **The detection ladder goes silent at the moment that matters.** <ul><li>The 1.5 s stinger min-gap gates every escalation after the first "curious" pin.</li><li>Notice, alerting and spot are all `stinger-gated`, so the player hears a -37 dBFS pin drop, then the catch.</li></ul> | <ul><li>`walk-4.jsonl` (clean rerun) t=54939 → 56098: sight, then notice, alerting and spot all gated, then caught 1.16 s later.</li><li>Bot replay: 18 of 19 player spots gated (Prologue) and 13 of 14 (Dead Hours).</li><li>Only 4 of 15 and 1 of 8 catches had any alerting, spotted or startle cue in the 3 s before.</li></ul> | <ul><li>The min-gap applies only to the same or a lower stage.</li><li>A higher stage always plays and cuts the ringing lower sting.</li><li>"Spotted" gets one signature cue that is never gated (SI-8).</li></ul> | B | S | fix |
| S3-2 | **`bark.startle` never fires in play.** <ul><li>`ifCalm` needs a stage jump from unaware or curious to alerting or spotted.</li><li>The sim always passes through suspicious, so the rule is dead.</li></ul> | <ul><li>0 startle plays in 72 bot runs and in every live run.</li><li>It works only when injected (`inject.jsonl` t=4178).</li></ul> | Trigger on a time window ("was unaware or curious 1.5 s ago") or on a meter jump of more than 50 % in 0.5 s, not on the previous stage. | H | S | fix |
| S3-3 | **Room reverb is sent pre-fader.** <ul><li>The send splits before distance gain, wall lowpass, pan, HRTF and the idle gain (synth.ts `playRecipe`: the split sits upstream of `vg`).</li><li>Far and walled sounds arrive as a bright, centred wash.</li></ul> | <ul><li>Guard-step reverb is constant at -40.8 dB at 1.5, 4 and 8 tiles, and through 2 walls.</li><li>A stairwell bark 10 tiles behind 2 walls: reverb -17.9 dB against dry -29.6 dB, so 12 dB over the muffled direct sound.</li><li>`r2-tests.json` T1, T1b.</li></ul> | <ul><li>Take the send after `vg` and the occlusion filter (post-fader).</li><li>Pan the wet.</li><li>Scale idle sends by the idle gain.</li></ul> | H | S | fix |
| S3-4 | **Laptop and phone speakers lose the tension cues (ears).** Share of energy below 150 Hz: <ul><li>heart.beat 98 %, sting.relief 100 %, drone.caught 100 %</li><li>takedown.kill 100 %, lockdown.slam 98 %, sting.alerting 93 %</li><li>the music pulse layer at tension 0.66: 83 %</li><li>the player's own walk: 95 %</li></ul> | `r-recipes.json` bands; `r-music.json`. | <ul><li>Small-speaker rule: every gameplay cue has at least 30 % of its energy above 250 Hz. A heart "click" at 600 to 900 Hz, a tick on the pulse, a mid thud on body drops.</li><li>Add it as a data test.</li></ul> | H | S | fix |
| S3-5 | **A guard behind a wall is inaudible past about 4 tiles.** <ul><li>The 800 Hz wall lowpass removes the boot layer.</li><li>The step body sits under `amb.air`.</li><li>These are the hidden guards the owner wants to keep.</li></ul> | <ul><li>Masking at the Prologue start: tile step behind a wall, best band SNR -0.7 dB at 4 tiles, -5 dB at 6 tiles, -13 dB at 8 tiles.</li><li>The same step with no wall: +17, +14 and +2 dB.</li><li>`r2-tests.json` T3.</li></ul> | <ul><li>Wall-occluded steps keep a 200 to 600 Hz thud (+6 dB) and a 1.2 kHz lowpass at -6 dB.</li><li>Make the ambience duck occlusion-aware (-6 dB for a walled step within 6 tiles).</li><li>Cut `amb.air` below 300 Hz by a further 4 dB.</li></ul> | H | S | fix |
| S3-6 | **Idle sounds are masked past 2 to 3 tiles, and none get through a wall.** | <ul><li>SNR at 2 / 4 tiles: sniff +3 / -3, cough +1 / -5, radio +5 / -0.7, mug +10 / +4.</li><li>Keys +18 / +12 and keyboard +11 / +5 carry.</li><li>Chair -15 / -21 dB: its recipe peaks at -51.6 dBFS. All 16 chair creaks in the soak were inaudible.</li></ul> | <ul><li>Idle gain 0.32 → 0.6.</li><li>Chair +20 dB.</li><li>Design idle sounds to be audible at 6 tiles, with a walled thud as in S3-5.</li></ul> | H | S | fix |
| S3-7 | **A door opening 4 tiles away is masked.** `door.open` peaks at -17.4 dBFS raw, against -6.6 for door.close. | SNR -1.6 dB at 4 tiles in the same room, -7.4 dB through a wall. | +8 dB, and a 1 to 2 kHz latch and handle. Doors are key information. | M | S | fix |
| S3-8 | **`door.peek` is inaudible**, and its caption claims a creak. | <ul><li>-48.8 dBFS peak at the player, -1.6 dB SNR.</li><li>In game it is also muffled by the door being peeked (g 0.596, lp 1500; `walk-4`).</li><li>44 % of its energy is below 150 Hz.</li></ul> | A 400 to 1200 Hz creak at about -26 dBFS, played unoccluded: the player's own hand is on the door. | M | S | fix |
| S3-9 | **The three level tracks are one arrangement above calm**, and the menu bed is the Prologue track verbatim. | <ul><li>Renders at tension 0.3, 0.66 and 1 agree within 0.2 dB per band across the three tracks.</li><li>The layer defs are identical; only root, mode, progression and the glass timbre differ.</li></ul> | Per-level tension layers and motif (SI-6); a distinct menu bed. | M | M | fix |
| S3-10 | **The score never sits above the room tone (ears).** | <ul><li>Calm phrases: -58 dBFS RMS against the air bed at -41.5 (15 dB under it).</li><li>Chase (tension 1): -43.5, level with the bed.</li></ul> | <ul><li>Music +6 dB from tension 0.66.</li><li>Duck the ambience with tension (-6 dB at chase).</li></ul> | M | S | fix |
| S3-11 | **The whole mix is about 20 dB too quiet (ears).** | <ul><li>Master about -43 dBFS RMS over 10 minutes (unweighted; LUFS would read lower).</li><li>The 10-minute peak is only -22.9 dBFS.</li></ul> | +12 dB master and a real limiter; target about -23 LUFS in play. | M | S | fix |
| S3-12 | **`sting.lost` plays "relief" while the guard is still hunting.** | <ul><li>70 lost_sight events (36 bot runs): the observer was curious 33 times, investigating 20, chasing 14, searching 2, and never back on patrol.</li><li>`walk-4`: the relief note 0.3 s after `bark.investigate`.</li></ul> | Play relief only on `state → return/patrol`; replace lost_sight with a neutral "eyes off" tick (SI-22). | M | S | fix |
| S3-13 | **Reaction barks lose to routine barks.** <ul><li>`door_noticed` always lands on the same tick as `state → investigate` (15 of 15). The 1 s per-guard gap drops `bark.door`: 1 play in 78 events.</li><li>`guard_missing` is dropped behind a chatter line.</li><li>On a hidden catch, the second grunt is dropped by its own 2 s cooldown.</li></ul> | `dn.mjs`; `inject.jsonl` t=10849 and t=27361. | <ul><li>Bark priority: reaction over state over chatter.</li><li>A higher bark replaces a lower one instead of waiting.</li><li>`door_noticed` replaces the investigate bark.</li></ul> | M | S | fix |
| S3-14 | **A spoken murmur plays under a thought bubble.** curious, investigate and standdown show "think" bubbles, but a 2 s talking murmur fitted to the thought's words plays aloud. | `walk-4` t=54051: `w=10`, "That's not where that was…" in a think bubble. | Thoughts get a closed-mouth "mm" or a breath, not syllables. | M | S | fix |
| S3-15 | **Point ambience is not panned.** <ul><li>Lamps, Noor's headphones and the server leak have no panner, only gain and lowpass.</li><li>Device loops get stereo pan only: no HRTF, no shelf.</li></ul> | webaudio.ts `startAmbience`, `startLoop`. | A panner per instance from the emitter position, and HRTF when headphones are on. | M | S | fix |
| S3-16 | **Rooms sound alike.** 15 of 29 rooms across the 3 maps have only `amb.air` at 0.8 to 1.0, at most 2 dB apart: lobby, corridors, kitchen, meeting, manager, washrooms, tech, ops, lockers. | `rooms-*.jsonl` (ambience RMS -39.5 to -46.9 for all rooms). | Room tones per kind (SI-5). | M | M | addition |
| S3-17 | **The preview page lags the game.** <ul><li>It uses the old 210 ms slapback, not the rooms.</li><li>No occlusion, idle sounds, fitted murmurs (`words`), calm rests, caught mix, pause or HRTF.</li></ul> The owner can't audition rounds 2 and 3 there. | Feature grep of the preview script: idle 0, occlusion 0, reverb 0; the embed is in sync (96 / 96). | <ul><li>The preview runs the game's own `WebAudioBackend` bundle.</li><li>Add scene presets: a guard behind a wall at 4 tiles, the cabinet with a guard closing in, the catch.</li></ul> | M | M | fix |
| S3-18 | **Run cadence equals walk (ears).** | 297 ms against 298 ms (`gaits.jsonl`). | Run cadence about 0.22 s (shorter stride for audio), and a scuff on alternate steps. | L | S | fix |
| S3-19 | **The up/down cue is too weak, and HRTF narrows left/right.** | <ul><li>Speakers: a 1 to 2.8 dB HF tilt only.</li><li>HRTF: a 2 to 4 dB tilt, but the level difference for a guard 3 tiles to the left falls from 5.4 dB (stereo) to 2.0 dB.</li></ul> | <ul><li>Below the player: a -6 dB shelf at 2.5 kHz.</li><li>Keep the stereo level difference alongside HRTF.</li></ul> | L | S | fix |
| S3-20 | **Captions announce inaudible sounds.** | <ul><li>140 sound captions in 10 idle minutes: 84 "[footsteps]", 15 "[typing]".</li><li>"[typing]" was captioned for a play at gain 0.012 lowpassed to 430 Hz.</li></ul> | Caption only above an audibility threshold (gain × occlusion), and merge repeats. | L | S | fix |
| S3-21 | **Repetition fatigue.** | <ul><li>30 identical radio check-ins in 10 minutes (3 per minute).</li><li>29 chatter lines, 10 distinct; three of Noor's lines played 5 times each.</li></ul> | <ul><li>Check-ins every 45 to 90 s as call and answer (SI-10).</li><li>No repeat of a line within 5 minutes; a deeper pool.</li></ul> | M | S | fix |
| S3-22 | **Pile-ups remain.** | <ul><li>The radio crackle starts 0.4 s into the 1 s chase shout (`walk-4` t=55701).</li><li>On a sighting: curious sting, curious bark, investigate bark and lost sting all within 1.07 s.</li></ul> | <ul><li>Radio with `after: bark.chase`.</li><li>Fix S3-12.</li></ul> | L | S | fix |
| S3-23 | **CPU: fine on the main thread, heavy on the audio thread when busy.** | <ul><li>Director about 5 ms per second (0.5 %); 192 soundCost calls per second.</li><li>A busy offline mix (6 ambience loops, chase music, 5 steps per second, barks, 2 convolvers) renders at 3.2x realtime at 48 kHz, about 30 % of a core.</li><li>About 31 nodes created per second while idle.</li></ul> | Mono reverbs at 24 kHz, a voice cap of 16 on low-end machines, and a "low" quality setting. | L | S | fix |
| S3-24 | **The cabinet muffle skips the voice bus** (buses ambience, music, sfx, foley). The barks are clear while their reverb (on sfx) is muffled. | `rules.hidden.buses` | Light muffle on voice (1.8 kHz), so barks stay readable. | L | S | owner |
| S3-25 | **The stingers were never redesigned for the bus high-pass.** | <ul><li>alerting: 93 % of its energy below 150 Hz, -9.3 dB through the bus, peak -30.8 dBFS.</li><li>sting.body: -10.2 dB, peak -30.2.</li></ul> | Rebuild them with their energy at 400 to 2600 Hz; move the drops to the music bus. | M | S | fix |
| S3-26 | **No per-door voices** (round-1 F28 carried over). Every door is `door.open` / `door.close`. | sounds.json | A small per-door voice set: sticky side door, heavy fire door, glass door (SI-1). | L | S | addition |
| S3-27 | **SOUND.md is stale.** It says `radio_check` is "not emitted yet"; it fires 3 times a minute. | npc escalation.ts:149; `soak` | Update the doc. | L | S | fix |

Counts: blocker 1, high 5, medium 13, low 8 (27 in total).

## 4. Improvements

| id | corner | improvement | inspired by (what it does) | how it fits ours | effort | impact |
|---|---|---|---|---|---|---|
| SI-1 | footsteps | Per-guard "kit" layer: keys on Kestle's belt, a squeaky sole on Pike, a heavier heel on Marrow. Gait tells intent: patrol even, investigate an irregular creep, chase a run. | Thief: guards are identified by armour jingle and walk; the sound tells you who and what mood. | Synth layers keyed by `characterOf` in `footsteps.guards.kits`. You learn who is behind the wall without seeing him. | S | high |
| SI-2 | spatial | Sound comes around corners: when the direct line is walled, place the sound at the nearest open doorway on the path, less muffled. | Thief: room and portal propagation; you hear a guard from the door he will come through. | `soundCost` already exists; add a BFS over open-door portals. It tells "which door is he coming from". | M | high |
| SI-3 | visible sound | Walled guard steps draw a faint ripple at the wall edge: direction, not identity. | Mark of the Ninja: every heard sound is drawn at its true reach. | It keeps the owner's hidden-guard suspense: you see that something walks there, not who or where exactly. It extends the existing heard pulses. | S | medium |
| SI-4 | reverb | Post-fader sends (S3-3) plus a listener-room send, so your own steps change tail when you enter the stairwell. | Dishonored: reverb on the player's own steps tells the space. | Two sends per play: source room and listener room. | S | medium |
| SI-5 | ambience | Room tones per kind, plus sparse "the building settles" one-shots placed in space: vent knocks, radiator ticks, a printer waking, the lift sighing at 2:00 (Kestle's own line). Some are red herrings. | Alien: Isolation: the station creaks and knocks so the player keeps listening. | A pool per zone kind; `amb.lift` triggered on the in-game clock pays off Kestle's line. | M | high |
| SI-6 | music | A per-level tension motif grown out of the room tone: Dead Hours' server fan pulses into the beat, Open Plan's printer shuttle becomes the ostinato. | Inside: the score rises from the world's own noises. Hotline Miami: one strong groove per level. | Replace the shared turn, clock, pulse and bass with a level-owned `motif` layer. | M | high |
| SI-7 | music / hidden | "Silence before the catch": when a guard closes on a hidden player, the room tone and music thin to near silence, leaving steps and the heart. | Alien: Isolation: the soundscape drops out in the locker as the threat nears. | Duck ambience and music by heartbeat intensity. | S | high |
| SI-8 | stingers | One signature "spotted" cue, never gated: short, 800 to 3000 Hz, about -16 dBFS. A ladder: curious tick, suspicious double tick, spotted cue. A higher stage pre-empts a lower one. | Metal Gear Solid: the "!" sound is unmistakable and always plays. | Data change plus the gate rule (S3-1). | S | high |
| SI-9 | barks | A prosody bank per state: a question rise, a frustrated fall, a sigh. Idle guards hum or whistle a short tune you can locate. Search barks grow more irritated over time. | Thief: guards hum, mutter "must've been rats" and get impatient. | Murmur contour presets, plus a hum layer in `idle.byRole`. | S | high |
| SI-10 | radio | Make the check-in a cycle: control calls, each guard answers in turn. A KO'd guard's missing answer is audible as silence, then `radio.unanswered`. | Alien: Isolation: radio chatter tells you the state of the world. | The events exist (`radio_check`, `guard_missing`). Sequence them as call and answer every 45 to 90 s. The player hears the clock ticking on a body. | S | high |
| SI-11 | barks | Startle tied to a sudden meter jump, not stage history (S3-2). | Metal Gear Solid: the guard's "huh?!" fires on a sudden sighting. | A senses meter delta in the payload; the rule `ifJump`. | S | medium |
| SI-12 | mix | Priority-based dynamic mix: stealth-critical cues (guard step within 4 tiles, bark, door) duck the bed, and cues under the audibility floor are culled and not captioned. | Battlefield (DICE's HDR audio): the most important sounds win the mix. | The gate already has priorities; add a loudness-floor estimate per play. | M | high |
| SI-13 | hidden | In the cabinet, a guard within 2 tiles bypasses the muffle on a close layer (cloth, breath, boot creak) while the room stays muffled. | Alien: Isolation's locker: the threat is intimate and loud, the world dull. | A `hidden.closeLayer` for walkers near the hide spot. | S | high |
| SI-14 | captions | Direction plus distance in captions ("[footsteps, near →]"), only for audible sounds; no repeats within 4 s. | The Last of Us Part II: directional captions with awareness tags. | Use the play gain to pick near, far or muffled. | S | medium |
| SI-15 | headphones | Apply HRTF to loops and ambience points too, and keep the stereo level difference. | Hunt: Showdown: positional audio is the core read. | Panner nodes per loop and instance (S3-15, S3-19). | S | medium |
| SI-16 | play by ear | Listen stance: hold still or crouch for 1 s, the room tone ducks 6 dB and guard sounds rise 6 dB. Audio only, no x-ray. | The Last of Us: listen mode (we take only the sound half, to keep the hidden-guard suspense). | A mix snapshot on a stance timer. | S | high |
| SI-17 | repetition | No-repeat memory across runs for chatter; check-in variants; murmur contour jitter. | Hades: big line pools, contextual lines, never the same line twice in a row. | The chatter picker keeps a last-heard set in the save. | S | medium |
| SI-18 | UI | Office-world UI cues (pen click, stapler, stamp) at an audible -30 dBFS peak. | Into the Breach: crisp UI clicks that belong to its world. | Rebuild `ui.*` recipes and raise the UI bus. | S | low |
| SI-19 | mix | The small-speaker rule as a test: every gameplay cue has at least 30 % of its energy above 250 Hz. | Handheld mixing for small speakers (Nintendo Switch titles mix for the built-in speakers). | An offline render in the audio tests (S3-4). | S | high |
| SI-20 | CPU | A fixed voice budget with priority stealing and a "low" mode (mono reverb, 16 voices). | Doom (1993): a fixed set of sound channels with priority stealing. | VoiceGate max from settings; mono IRs. | S | low |
| SI-21 | play by ear | An approach cue: an unseen guard closing on you within 6 tiles adds a soft rising two-note under the music, faster as he closes. | Jaws' two notes and Alien: Isolation's tracker beep rate. | It derives from the closing speed of the walkers. **Owner ears**: it may over-inform. | M | high |
| SI-22 | stingers | Phase model instead of `sting.lost`: evasion (music holds), caution (searching), normal (the relief sting only when he returns to patrol). | Metal Gear Solid's alert → evasion → caution phases, each with its own music. | Drive it from `state`, not `lost_sight` (S3-12). | S | medium |

## 5. Corners checked

- Footsteps: player gaits and cadence, surfaces, guard boots, crouch.
- Spatial: pan, distance, wall occlusion, vertical shelf, HRTF.
- Room reverb (send point, per kind).
- Ambience: per-room beds, lamps, headphones, zone fade.
- Music: three tracks and the menu bed; calm phrases and rests; tension layers; level against the bed.
- Stingers: ladder, gating, band and high-pass.
- Guard reactions: startle, lost track, hide-seen grunt, cabinet yank, radio check-in, unanswered radio, door, report (guard and civilian), alarm and tiers, chatter, per-character voices, thought vs speech.
- UI: menu cues, rewind.
- Mix: bus levels, ducking, overall loudness.
- The cabinet muffle and heartbeat.
- Captions and bubbles.
- The headphones setting.
- Playing by ear: same room, through a wall, posted guards, doors.
- Repetition over 10 minutes.
- CPU: main thread, audio thread, node churn.
- The preview page.

## 6. Owner questions

1. **Should "spotted" always sound, with one signature cue that is never gated?** Recommend **yes**. It is a blocker today (S3-1, SI-8). **(ears: pick the cue)**
2. **Small-speaker rule: every gameplay cue gets a mid-band layer, even if the mix is a little less cinematic on big speakers?** Recommend **yes** (S3-4, SI-19). **(ears on laptop speakers)**
3. **Listen stance: hold still for 1 s and the room dips while guards come up, audio only, no x-ray?** Recommend **yes**. It strengthens the hidden-guard keeper instead of spoiling it (SI-16).
4. **Radio check-ins as a call-and-answer cycle, so a knocked-out guard's missing answer is the clock on the body?** Recommend **yes** (SI-10).
5. **Should the cabinet muffle the guards' voices too?** Recommend a **light** muffle at 1.8 kHz (S3-24). **(ears)**
6. **Raise the overall loudness about 12 dB with a limiter?** Recommend **yes** (S3-11). **(ears on laptop and headphones)**
7. **A per-level tension motif grown from each level's room tone, replacing the shared layers?** Recommend **yes** (S3-9, SI-6). **(ears)**
8. **An approach cue when an unseen guard closes in?** Recommend **try it, behind a setting**: it may over-inform (SI-21). **(ears)**

## 7. Top 5

1. **S3-1 + S3-2 + S3-25 (SI-8): an audible, never-gated detection ladder** with a working startle.
2. **S3-5 + S3-6 + S3-7 (SI-2): guards, idle guards and doors audible through walls.** Keep a thud band behind walls, raise the idle sounds and doors, and make the duck occlusion-aware.
3. **S3-3: post-fader reverb**, so walls and distance hold for barks, idles and doors.
4. **S3-4 + S3-11 (SI-19): the small-speaker rule and a louder master.** The heartbeat, pulse and thuds must survive a laptop.
5. **S3-9 + S3-10 + S3-16 (SI-5, SI-6): rooms and levels that sound different.** Room tones per kind, a per-level motif, and music that rises above the bed at tension.
