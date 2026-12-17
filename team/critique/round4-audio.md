# Critic round 4: audio

Build: `game/apps/web/dist` built 2026-12-17 16:52 (newer than every audio, map and sidecar source). I copied it to scratch and served it on 127.0.0.1:**8865**: port 8855 was already held by another process (`node server.mjs`, pid 912704, started 13:36, not mine, left alone). Headless Chromium drove it with real keys and the gamepad blocked.

I can't listen, so everything here is measured:
- **Live logs:** every bus event, director outcome, `backend.play` (gain, lowpass, bus, words), loop, duck, caption and bubble, plus bus taps (RMS and peak per 85 ms).
- **Two full Records Vault clock runs** (430 s, 03:50 to 04:10):
  - parked at the van spawn: `l3-van.jsonl`;
  - hidden in the passage cabinet (the golden route's "wait for four" spot) until 04:00:23, then standing in the passage: `l3-cab.jsonl`.
- **A live detection on c1-l3** (walk up the ramp into the desk): `chase4.jsonl`.
- **60 s idle taps on all four levels:** `idle-*.taps.json`.
- **The three scripted c1-l3 routes** (golden, clever, loud), replayed headless through the real `AudioDirector`. The listener has live positions and the sim's own `soundCost`, so walls are applied as in the game: `routes.json`.
- **An audibility map:** the gain at every free tile for each clock cue's emitter (`routes.json` → `audibility`).
- **Bot replays** (24 runs per map, ghost, normal and reckless) through the director: `bot4-l3.out`, `bot4-old.out`.
- **Offline renders through the game's own `WebAudioBackend` and `Synth`:**
  - every recipe at 24 and 48 kHz (`rec4.json`, `rec4b.json`);
  - clock cues against the logged c1-l3 beds, at the logged gains, full range and through a laptop high-pass (2 × 300 Hz) (`mask4.json`);
  - all five scores at tension 0, 0.3, 0.66 and 1, compared by band profile and pitch-class (chroma) cosine (`music4.json`);
  - the round-3 masking, reverb and stinger tests re-run (`r2-tests.json`).

Evidence (scratch): `/tmp/claude-1000/s/849064033906/scratchpad/a4/w/`. Shots: `shots/r4-audio-l3-van-end.png`, `shots/r4-audio-l3-cab-end.png`, `shots/r4-audio-l3-spotted.png`, `shots/r4-audio-l3-chase-end.png`. Items that need the owner's ears are marked **(ears)**.

Facility time in this file: 1 real second = 3 facility seconds; the clock starts at 03:50 at t = 0.

## 1. Verdict

The round-3 fixes are real in the build:
- The detection ladder is never gated now.
- Walls, idle sounds, doors and the peek carry.
- Reverb follows the fader.
- Thoughts hum instead of talking.

The Records Vault has 13 well-built clock sounds, but the clock is not heard:
- Every warning is the same two UI ticks, and each of the three headline moments lands on top of a roll-call sound.
- The vault, van, gate and shutter cues are out of earshot from most of the map.
- The basement bed is 20 dB quieter than every other level, so the wait for four is dead air.

**Score: 6/10 (round 3: 5). Records Vault: 4.5/10.** Thief and Mark of the Ninja make the world's schedule audible wherever you stand. Hitman gives every scripted beat an in-world sound you can time without the UI. Here the clock lives in the HUD strip.

## 2. Round-3 check

| R3 | Status | Evidence |
|---|---|---|
| S3-1 ladder gated | **fixed** | <ul><li>0 gated spots in 61 bot spots: harbour-4b 0/22, c1-l2 0/21, c1-l3 0/18.</li><li>Catches with an alerting, spotted or startle cue in the 3 s before: c1-l2 15/16, c1-l3 11/12, harbour-4b 12/20. The other 8 have no sighting at all: "0.00:sting.caught" alone.</li></ul> |
| S3-2 startle dead | **fixed** | <ul><li>23, 23 and 20 startles in the replays (harbour-4b, c1-l2, c1-l3).</li><li>Live c1-l3: `bark.startle` 0.46 s after the first notice (`chase4.jsonl`).</li></ul> |
| S3-3 pre-fader reverb | **fixed** | Wet-only energy with the dry gain at 1e-6 is -113 dB at every distance (round 3: a constant -40.8 dB). The send follows the fader (`r2-tests.json` T1, T1b). |
| S3-4 small speakers | **half** | <ul><li>With the team's own method (4th-order 250 Hz high-pass) on the real Web Audio synth at 48 kHz, 3 of 109 recipes are under 30 %: takedown.subdue 28 %, takedown.kill 29 %, sting.caught 30 %.</li><li>The test passes on a JS approximation of the synth ("not sample-exact", test/render.ts).</li><li>An FFT bin count puts heart.beat at 26 % and power.cut at 13 % above 250 Hz.</li><li>New: AU4-11.</li></ul> |
| S3-5 walled steps | **fixed** | Masking at the round-3 spot, before the new walled-thud layer: a tile step behind a wall is +11 dB at 4 tiles, +7.5 at 6 tiles and -0.1 at 8 tiles (round 3: -0.7, -5 and -13). |
| S3-6 idle masked | **fixed** | SNR at 2 / 4 tiles: sniff +17 / +11, cough +15 / +9, chair +16 / +10 (round 3: -15 / -21), mug +18 / +12. |
| S3-7 door.open masked | **fixed** | +14.3 dB at 4 tiles; +2.4 dB through a wall at the old 800 Hz lowpass, so better at the new 1.2 kHz (round 3: -1.6 and -7.4). |
| S3-8 door.peek | **fixed** | +22 dB best band. |
| S3-9 one arrangement above calm | **half** | <ul><li>At calm and 0.3 the four tracks differ: chroma cosine 0.02 to 0.75, band profile 4.5 to 19.5 dB apart.</li><li>At tension 1 they are one piece again (AU4-14).</li></ul> |
| S3-10 score under the bed | **fixed (data)** | `tensionMix` +6 dB music and -6 dB ambience from 0.3 to 0.66. Not heard. |
| S3-11 mix 20 dB quiet | **half** | <ul><li>60 s idle, master tap plus the +12 dB makeup: about -38 to -40 dBFS RMS on all four levels, still about 15 dB under -23 LUFS.</li><li>c1-l3's bed is 20 dB under the others (AU4-4).</li></ul> |
| S3-12 relief while hunting | **fixed** | `sting.lost` is a neutral tick. `sting.relief` plays only on a return to the route: 12, 14 and 17 plays in the replays. |
| S3-13 reaction barks lose | **fixed** | `bark.door`: 21 plays (harbour-4b) and 36 (c1-l2), against 1 in 78 events in round 3. |
| S3-14 murmur under thought | **fixed** | Live logs: `bark.curious` and `bark.investigate` play with `words=None`; `bark.calm` gets 7 to 12 words. |
| S3-15 point ambience not panned | **not re-measured** | Claimed in SOUND.md. |
| S3-16 rooms alike | **half** | <ul><li>New beds for the lounge, restroom, lobby and storage, plus four for c1-l3.</li><li>c1-l3's locker room is zone kind `lounge`, so it plays the office fridge cycle (AU4-17).</li></ul> |
| S3-17 preview lags | **fixed** | The engine-driven Scenes panel, including "c1-l3 clock". |
| S3-18 run = walk cadence | **not re-measured** | — |
| S3-19 weak up/down | **fixed (data)** | Shelf -6 dB at 2.5 kHz, `hrtfKeepPan` 0.5. Not re-measured. |
| S3-20 captions for inaudible sounds | **half** | Gated at gain 0.05 now. But the van driver is captioned "↓ [typing]" 13 times in the yard (AU4-9). |
| S3-21 repetition | **not** | On c1-l3, `radio.call.control` and the answers play 2.94 times a minute each: 24 radio cues a run from 1 call recipe and 3 answer variants (AU4-12). |
| S3-22 pile-ups | **half** | <ul><li>The radio now plays ahead of the chase shout, not inside it (radio at +0.40 s, shout at +0.744 s).</li><li>A detection is still 9 cues in 1.1 s, and the shout plays after the caught sting (AU4-13).</li></ul> |
| S3-23 CPU | **improved** | c1-l3 creates 4,483 nodes in 430 s, about 10 a second (round 3: 31 a second idle). |
| S3-24 cabinet voice muffle | **fixed (data)** | `hidden.light.voice` 1.8 kHz. |
| S3-25 stingers under the bus high-pass | **fixed** | The high-pass costs ≤ 0.9 dB now (round 3: 9 to 10 dB). Spotted peaks at -10.5 dBFS, alerting at -11. |
| S3-26 per-door voices | **not** (deferred) | At 04:00 the vault door also plays the office `door.open` (AU4-6). |
| S3-27 SOUND.md stale | **fixed** | The radio, clock and c1-l3 sections are current. |

Counts: fixed 16, half 6, improved 1, not 2, not re-measured 2. Of the 16, 3 are fixed only in data (S3-10, S3-19, S3-24): unheard, no credit for the effect yet.

## 3. New findings

**RV** marks a Records Vault finding.

| id | finding | evidence | fix | sev | size | class |
|---|---|---|---|---|---|---|
| AU4-1 **RV** | **Every clock warning is the same sound.** <ul><li>`clock.warn` (two soft UI ticks) plays 10 times in a run: 7 for roll calls, then the shift, the vault and the van.</li><li>The 10 s warning that the van is about to leave sounds exactly like "roll call in 10 s".</li><li>It cries wolf every 40 s.</li></ul> | <ul><li>`l3-van.sum`: warnings at 19, 79, 89, 139, 189, 199, 259, 319, 379 and 389 s.</li><li>Bot replay: `clock.warn` 1.44 a minute.</li><li>In the van yard it is only +8.7 dB over the bright yard bed (`mask4.json`).</li></ul> | <ul><li>One voice per step (AU4-I1).</li><li>Roll-call warnings drop to a radio squelch from the cage, or to nothing (the HUD strip has it).</li><li>The two ticks are kept for the 3 headline steps only.</li></ul> | H | S | fix |
| AU4-2 **RV** | **All 3 headline moments land on top of a roll call.** <ul><li>Roll calls fall at 03:51:30 plus every 3 minutes, with a warning 30 s before.</li><li>03:54:30: the shift warning, the roll call, its radio net tone and the first call, all at one instant.</li><li>04:00:00: the vault lock and the roll-call warning.</li><li>04:09:30: the van warning, the roll call and its call.</li></ul> | <ul><li>`l3-cab.sum` at 89.3, 199.3 and 389.3 s.</li><li>Bot timelines: the same 3 collisions in 18 of 18 runs that reach 04:00.</li><li>`radio.rollcall` and `radio.call.control` start 0.1 s apart in 83 of 83 roll calls.</li></ul> | <ul><li>Headline steps own a ±4 s window: a roll call inside it slides 5 s later, and so do its warning and its radio.</li><li>Or start the roll calls at 03:52:15.</li><li>The net tone and the first call play in sequence, not 0.1 s apart.</li></ul> | H | S | fix |
| AU4-3 **RV** | **The clock's own sounds are out of earshot from most of the map.** Every placed cue uses the 14-tile range and the wall cost. | <ul><li>Share of free tiles where a cue reaches gain ≥ 0.05: vault 16 %, van 32 %, gate 25 %, shutter 39 %, driver's cab 29 %.</li><li>From the passage the van start and pull-away are `silent` (`l3-cab.sum` 389.3 and 399.3).</li><li>From the van spawn, `gate.chain` (the "the gate is your way out now" cue) never plays, at 17.5 tiles.</li><li>The clever route's payoff, the early open at the console, plays `vault.timelock` at gain 0.008 lowpassed to 500 Hz (`routes.json`, route-clever, 57 s).</li></ul> | <ul><li>Headline cues get a map-wide layer: the far knock exists for the lock only. Add a far layer for the van start and pull-away, the gate and the shutter, carried through portals (AU4-I4).</li><li>The override plays at the console as well as at the door.</li><li>`atName` cues get their own `maxTiles`.</li></ul> | H | S | fix |
| AU4-4 **RV** | **The Records Vault's room tone is 20 dB quieter than every other level.** <ul><li>`amb.air` is off and the basement bed replaces it at a much lower level.</li><li>Between events the level is near silence. On laptop speakers it is silence.</li></ul> **(ears)** | <ul><li>60 s idle ambience bus: c1-l3 -72.2 dBFS; harbour-4 -54.8, c1-l1 -53.1, c1-l2 -52.5.</li><li>Rendered bed at the passage: -54 dBFS full range, -69 dBFS through a laptop high-pass.</li><li>`amb.basement` centroid 350 Hz, f50 176 Hz (`mask4.json`).</li></ul> | <ul><li>Basement bed +10 dB, with its detail in 400-1200 Hz (duct rattle, vane tick).</li><li>Add sparse placed one-shots (AU4-I10).</li></ul> | H | S | fix |
| AU4-5 **RV** | **The wait for four has no sound arc.** <ul><li>In the passage cabinet from 03:55 to 04:00 (100 real seconds), the player hears the basement bed, muffled murmurs and one `vault.dial` at 03:59:30, +5 dB over the bed.</li><li>The time-lock ticking (`amb.vault`) is a vault-zone bed with a 2-tile fade. It is 0 at the cabinet, 6 tiles away, so it plays only inside the room you can't enter until it stops mattering.</li><li>Its "tick" is a 1 Hz square-gated hiss at -59 dBFS, centred at 6.3 kHz.</li></ul> | <ul><li>`l3-cab.jsonl` pos samples: `amb.vault` 0 throughout.</li><li>`mask4.json`: cabinet `vault.dial` +5.2 dB, peak -48 dBFS.</li><li>Bed render: `amb.vault`.</li></ul> | <ul><li>Make the time lock the level's heartbeat: a point emitter at the vault door, heard through the anteroom door and the passage wall with a thud band.</li><li>A clear 1 Hz tick at 2-4 kHz that gains a second wheel at 03:58 and whirrs at 03:59:30 (AU4-I2).</li></ul> | H | M | fix |
| AU4-6 **RV** | **04:00 piles 5 sounds into 0.1 s, and the caption loses the clunk.** <ul><li>`vault.timelock`, `vault.timelock.far`, `door.unlocked`, the office `door.open` and `bark.curious`.</li><li>Sable goes curious at his own scheduled door, every run.</li><li>At the golden route's waiting spot the caption reads "→ [door opens]", not "[the vault lock clunks open]".</li></ul> | <ul><li>`l3-cab.sum` 199.3-199.5.</li><li>Bot replay: `bark.curious` with the far knock in 18 of 18 runs.</li></ul> | <ul><li>A clock-driven open suppresses `door.unlocked` and `door.open`: the timelock recipe already has the door settling.</li><li>Sable gives a satisfied grunt 0.8 s later, not a curious hum.</li><li>The clock caption wins over door captions.</li></ul> | M | S | fix |
| AU4-7 **RV** | **The loud route's clock on the body is inaudible.** The missed answer plays at the stowed body; the partner's report and the dock shutter are placed too. | <ul><li>`routes.json` route-loud: the missed answer at 152.5 s, `guard_missing` at 157.5 s and the dock step at 167.5 s.</li><li>Not one `radio.unanswered`, `radio.report.missing` or `dock.shutter` play reached the player in the passage. Only the flat `alarm.up`.</li><li>Shutter from the passage: -18 dB SNR at best (`mask4.json`).</li><li>From the van, all 6 roll calls are `silent` at Sable (`l3-van.sum`).</li></ul> | <ul><li>Control's call for a downed guard is heard on the handset of the living guard nearest the player (AU4-I8).</li><li>The shutter gets a far layer: a motor whine and a slam through the walls.</li></ul> | H | S | fix |
| AU4-8 **RV** | **The finish line is silent until 10 s before it leaves.** <ul><li>The van idles only between the warning and the step: 10 real seconds.</li><li>Before that the parked van and its driver's cab make no engine or cab sound.</li><li>Bots win at 297-336 s, so 0 of 24 bot runs ever hear `van.start`.</li></ul> | `l3-van.sum`: `startLoop van` at 389.2 s, `stopLoop` at 399.2 s; bot replay plays. | <ul><li>The cab radio is heard from 04:05.</li><li>The engine idles from 04:08 and revs at 04:09:30 (AU4-I9).</li><li>Agree with levels, since it adds information.</li></ul> | M | S | fix |
| AU4-9 **RV** | **The van driver sounds like an office worker.** His idle set in the yard is `[typing]` × 13, `[mug clinks]` × 13, `[chair creaks]` × 8 and `[sniffs]` × 13 in 7 minutes, at gain 0.35-0.6, all captioned. | `l3-van.jsonl` idle plays and captions ("↓ [typing]" while he stands under the canopy). | <ul><li>Idle sounds by character or post: a lighter flick, a drag and exhale, a boot scuff on concrete, a key ring.</li><li>After 04:05, the cab radio and the heater fan (his own line).</li></ul> | M | S | fix |
| AU4-10 **RV** | **Clock-timed murmured lines play at the wrong time.** | <ul><li>"Three fifty-nine. One more minute of being a door." at 04:02:02.</li><li>"Four, the lock opens. Ten past, the van goes." at 04:07:10, after the lock opened.</li><li>The driver's "Five past, I'm in the cab" at 03:51:39 (fine) and again at 04:07:11, when he is already in the cab (`l3-cab.sum`, `l3-van.sum`).</li></ul> | Chatter lines carry clock tags (`before: lock`, `after: cab`), and the picker reads the clock. Shared with story. | M | S | fix |
| AU4-11 **RV** | **The one clock cue heard everywhere dies on a laptop.** <ul><li>`vault.timelock.far` (the map-wide 04:00 knock) has f50 258 Hz and 17 % of its energy above 600 Hz.</li><li>Through a laptop high-pass its peak drops 15 dB (-19.3 to -34.2 dBFS).</li><li>`clock.shift` drops 11 dB (-14.8 to -26).</li></ul> **(ears, laptop)** | `rec4.json`, `mask4.json` laptop rows. | <ul><li>Give the far knock a 600-1500 Hz steel "tock" and a ring on the third bolt.</li><li>Keep the low body for big speakers.</li></ul> | M | S | fix |
| AU4-12 **RV** | **The roll-call radio is the new repetition fatigue.** <ul><li>6 roll calls a run, each a net tone and 3 call-and-answer pairs: 24 radio cues from 1 call recipe and 3 answer variants, every 60 real seconds.</li><li>Round 3 objected to 3 check-ins a minute; it is the same rate now.</li></ul> | Bot replay: `radio.call.control` 2.94 a minute, answers 2.94 a minute. | <ul><li>Only Sable's base station plays the net tone.</li><li>Answers are murmur contours with jitter.</li><li>From the second roll call on, only the guard nearest the player answers aloud; the others are a short squelch.</li></ul> | M | S | fix |
| AU4-13 | **A detection is a smear: 9 cues in 1.1 s, and the shout outlives the catch.** <ul><li>Stings: suspicious at +0.27 s, alerting at +0.46, spotted at +0.68.</li><li>Startle, investigate bark and radio follow, then the chase shout at +0.744 s plus its delay.</li><li>That puts the chase shout 0.36 s after `sting.caught`.</li></ul> | `chase4.jsonl` (ct 4.42 to 5.88); shot `r4-audio-l3-spotted.png`. | <ul><li>Stages within 0.3 s collapse to the highest one.</li><li>`caught` cancels pending barks for that guard, except the grunt.</li></ul> | M | S | fix |
| AU4-14 | **The chase is one piece of music across all levels.** At tension 1 the four tracks match: chroma cosine 0.94-0.98, band profiles 1.9-7.8 dB apart. Records Vault and Open Plan differ by 1.9 dB. | `music4.json`: at calm the same pairs are 0.02-0.72 apart. | The bass and hit follow the level's root and mode; the level's motif carries into the chase (AU4-I12). | M | M | fix |
| AU4-15 **RV** | **Records Vault's calm score is the quietest and thinnest.** <ul><li>Silent 80 of 120 s, active mean -49.6 dB (the others -45).</li><li>Nothing below 150 Hz (band -45 dB).</li><li>On top of AU4-4, calm play is near silence.</li></ul> **(ears)** | `music4.json` records-vault@0. | Fewer rests at calm (60 % → 45 %) or a held pad under the tick. Decide together with AU4-4. | L | S | owner |
| AU4-16 **RV** | **Dead or mismatched room data.** <ul><li>`rooms.vehicle` and the `vehicle` room gains never apply: c1-l3 has no zone of kind `vehicle`, and the van spawn sits in the yard zone.</li><li>The locker room is zone kind `lounge`, so it gets the office fridge (`amb.lounge`, no `levels` limit).</li></ul> | `maps/c1-l3.json` zones; `l3-van.jsonl` (amb.lounge instance present). | <ul><li>A `vehicle` zone over the van.</li><li>A `lockers` kind with a steel-locker tone (a hanging padlock ticking on a vent draught).</li></ul> | L | S | fix |
| AU4-17 | **The small-speaker test measures a model, not the synth.** test/render.ts approximates the synth; the real Web Audio render fails 3 recipes at 28-30 % by the same method. | `rec4b.json`. | Run the rule through `OfflineAudioContext` in a browser test, or tolerate ±2 % and fix the 3 takedown and caught cues. | L | S | fix |
| AU4-18 | **The mix is still quiet.** About -38 to -40 dBFS RMS output in idle play on all levels, about 15 dB under the -23 LUFS target set in round 3. **(ears)** | `idle-*.taps.json`: master tap -49.9 to -52.5, +12 dB makeup after it. | A further +6 dB master, with the limiter checked on the caught drone. | L | S | fix |

Counts: high 6, medium 8, low 4 (18 in total; 14 Records Vault).

## 4. Improvements

| id | corner | improvement | inspired by (what it does) | how it fits ours | effort | impact |
|---|---|---|---|---|---|---|
| AU4-I1 | clock voices | Each clock step gets its own diegetic warning: <ul><li>roll call: the cage base station squelches open;</li><li>shift: a buzzer pre-ring;</li><li>lock: the time lock's second wheel engages;</li><li>van: the starter.</li></ul> The UI tick stays only as a backup. | Hitman (2016): scripted beats are announced in the world (a PA call, applause, a phone ring), so you time them by ear, without the UI. | The sounds exist; this is rule data per step id. The player learns 4 sounds, not 1 tick. | S | high |
| AU4-I2 | the wait | The time lock as the level's heartbeat: a 1 Hz escapement tick heard from the anteroom, corridor and passage through walls; a second wheel at 03:58 (2 Hz); the dial whirr at 03:59:30; a held silence of 0.5 s before the clunk. | Dishonored 2's Clockwork Mansion: the machinery winds up audibly before a room moves, so you brace for it. | It turns the 100 s cabinet wait into a countdown you hear, and the score's tick motif can lock to it. Original, and only this level has it. | M | high |
| AU4-I3 | headline steps | A basement tannoy: a two-note chime plus a wordless murmur at the shift, 04:00 and 04:09, flat and map-wide. | Hitman's PA announcements and Alien: Isolation's station PA: the building talks to everyone at once. | One `tannoy` recipe on the sfx bus; the bubble shows the words. It fixes AU4-3 without breaking the placed sounds. | S | high |
| AU4-I4 | propagation | Clock cues travel through open portals (the stair and the ramp) as dull copies, so the van is heard in the locker room and from the stacks' south end. | Thief: sound travels by room and portal, so you hear things from the door they will come through. | Round 3's SI-2, scoped to `atName` cues only: about 6 emitters on one map. | M | medium |
| AU4-I5 | Teague | Teague's coin habit as sound: a flip-and-catch "tink" every 6-10 s on his sweep, placed and walled. | Thief's guards hum and whistle; Metal Gear Solid's guards yawn and sneeze. Habits tell you where an unseen guard is. | It keeps the hidden-guard suspense the owner likes: you hear the rover in the dark stacks, not see him. The van coin lure ("his coin") becomes the same sound family. | S | high |
| AU4-I6 | Lowell | The fixer walk: a torch click on, slow uneven steps, a nervous hum that stops dead when he hears something, the breaker's clack and the hum of the lights returning. | Alien: Isolation: the human NPCs' nervous chatter and silences tell you their state. | It sells "afraid of the dark" by ear and makes the clever route's window audible. | M | high |
| AU4-I7 | Sable | "Not on my sheet": after an early open, Sable keys an urgent radio call (a different chirp) and his search barks grow more irritated. | Metal Gear Solid: a guard radios HQ when something is off, and the radio tells you the alert has spread. | It pays off the known-not-built suspicion, with sounds and rules only. | S | medium |
| AU4-I8 | roll call | The missed answer heard map-wide: control's call goes to every living guard's handset; the player hears it from the nearest guard ("Teague? … Teague?"), then silence, then the report. | Payday 2's pager: a downed guard's radio demands an answer, and the timer is heard, not shown. | The loud route's cost becomes a sound in the player's room. Rule change: `at: nearestLivingGuardToPlayer`. | S | high |
| AU4-I9 | the van | The van as a beacon: engine cooling ticks early, the cab radio from 04:05 (muffled music under his heater line), idle from 04:08, revs at 04:09:30. | Payday 2's escape van: the getaway's engine is the finish line you run toward. | It gives the yard a sound to steer by, and the deadline becomes a growing engine. | S | high |
| AU4-I10 | room tone | A basement with life: the bed +10 dB, with detail at 400-1200 Hz, plus placed one-shots: <ul><li>pipes knocking, a sump pump cycling;</li><li>paper settling in the stacks;</li><li>the blocked lift's motor sighing.</li></ul> Some are red herrings. | Alien: Isolation: the station knocks and creaks, so you keep listening. | It fixes AU4-4 and gives waiting texture. The pool is per zone kind. | M | high |
| AU4-I11 | breaker | Cutting the stacks circuit kills the 120 Hz tube hum (with a 1-2 kHz ballast buzz added so laptops hear it) in the stacks, corridor and anteroom: the silence spreads, and comes back with a flicker-tick. | Splinter Cell: shooting out a light kills its hum, and guards remark on it. | `power.cut` exists; the beds already follow circuits. Small-speaker safe with the buzz layer. | S | medium |
| AU4-I12 | music | Level-owned chase layers: the bass and hit on the level's root and mode; the Records Vault chase keeps the escapement at double time. | Hotline Miami: each level owns its peak track. Hitman: combat music per location. | It fixes AU4-14; the tracks already own their motifs. | M | medium |
| AU4-I13 | stingers | Collapse the ladder: stages within 0.3 s play only the top cue; `caught` cancels pending barks. | Metal Gear Solid: one "!" that always lands clean. | Two rules in the stinger gate (AU4-13). | S | medium |
| AU4-I14 | music × clock | The last 30 s before 04:00 and 04:10: the score's tempo and density lock to facility seconds (one tick per 3 facility seconds), then stop dead on the step. | Payday 2: the music turns at the point of no return. | Driven by `clock_warn`; music only, no new sounds. | S | high |
| AU4-I15 | driver | A smoker's idle set and clock-tagged lines; after the cab, his radio and heater. | Hitman: an NPC's smoke break is heard (the lighter, the cough) before it is seen. | It fixes AU4-9 and AU4-10. | S | medium |
| AU4-I16 | captions | Clock captions carry the facility time ("04:00 · the vault lock clunks open") and win over door captions. | The Last of Us Part II: captions name what matters and where. | It ties the sound to the HUD strip for deaf players and for laptop players. | S | low |

## 5. Corners checked

- **Records Vault clock:** each step's sound, warning, placement, range, walls, collisions, captions and repetition, across a full 03:50-04:10 run from the van and from the waiting cabinet.
- **Records Vault routes:** golden, clever (override and the skipped lock) and loud (missed calls, `guard_missing`, the shutter, the alarm tier), replayed through the director with live positions.
- **Records Vault beds:** basement, stacks, vault, yard; the locker room and vehicle zones; levels against the other maps.
- **Records Vault score:** calm, 0.3, 0.66 and 1 against the other three tracks and the menu.
- **Records Vault voices:** Sable, Lowell, Teague, the driver; murmurs, thoughts, and the clock fit of chatter.
- **Detection:** the ladder, startle, chase, radio and caught on c1-l3 live; the gating and warnings on 4 maps in replays.
- **Re-checks:** walls, idle sounds, doors and the peek (masking); reverb send; the stinger high-pass; the small-speaker rule on the real synth; overall loudness on 4 levels; node churn; captions; repetition.
- **Laptop survival:** clock cues and beds through a 2 × 300 Hz high-pass.
- **Not re-measured this round:** run cadence (S3-18), point-ambience pan (S3-15), the vertical shelf (S3-19), the console hold sound, and the listen stance and approach cue live.

## 6. Owner questions

1. **Should the three headline clock moments (shift, 04:00, the van) be heard map-wide through a diegetic basement tannoy and far layers, even when the player is far away?** Recommend **yes** (AU4-3, AU4-I3). **(ears)**
2. **Should a missed roll call be heard from the guard nearest the player, so the loud route's cost reaches the player wherever they are?** Recommend **yes** (AU4-7, AU4-I8).
3. **Raise the Records Vault room tone by about 10 dB with mid-band detail, instead of the near-silent basement?** Recommend **yes**; silence on laptops is not suspense (AU4-4, AU4-I10). **(ears, laptop)**
4. **Make the time lock the level's audible heartbeat, rising into 04:00?** Recommend **yes** (AU4-5, AU4-I2).
5. **Give the van sound before 04:09:30 (the cab radio from 04:05, idle from 04:08)?** It adds information, so it needs the levels critic's agreement. Recommend **yes** (AU4-8, AU4-I9).
6. **Teague's coin as a placed sound habit?** Recommend **yes**: it serves the hidden-guard keeper (AU4-I5).

## 7. Top 5

1. **AU4-1 + AU4-2 (AU4-I1): one voice per clock step, and the headline steps own their moment.** A roll call never lands on the shift, the lock or the van.
2. **AU4-3 + AU4-7 (AU4-I3, AU4-I8): the clock is heard wherever you stand.** A tannoy and far layers for the headline steps, the missed answer on the nearest guard's handset, the clever route's open audible at the console.
3. **AU4-5 (AU4-I2, AU4-I14): the time lock as the wait's heartbeat,** ticking through the walls and rising into a dead stop at 04:00.
4. **AU4-4 + AU4-11 (AU4-I10, AU4-I11): a basement that sounds alive and survives laptops.** Bed +10 dB in the mids, placed one-shots, the breaker kills the hum, and the far knock gets a steel "tock".
5. **AU4-13 + AU4-14 (AU4-I12, AU4-I13): detection and chase with identity.** Collapse the stinger smear, let the catch cancel the shout, and give each level its own chase layers.
