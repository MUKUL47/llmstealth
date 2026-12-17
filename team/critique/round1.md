# Critique, round 1 (2026-12-17)

Independent critic, review only. What I played: the demo built from `game/` at the start of this review, copied out and served (harbour-4 "Carbon Copy"). Since then `apps/web/src/demo.ts` has gained level select and c1 maps, so re-check HUD items against the newest build. I drove it with real key and mouse input in headless Chromium: 9 scripted runs (a win, caught runs, idle at spawn, takedowns, carry, side door, pause). I also opened the feel mock with `?map=harbour-full`, `c1-l1` and `c1-l2`, the story prototype (`packs/ui/story`) and the shell menu preview. Bot soak: `node packages/bots/dist/main.js`, 10 runs on harbour-4 and 6 on harbour-full. Audio was judged from data only: `content/audio/sounds.json` and SOUND.md against `docs/EVENTS.md`.

Shots are in `team/critique/shots/`. Two have odd names: `r1-end-1797465664641.png` is a caught card, and `r1-end-a-won.png` is the won card.

## 1. Verdict

- **Not fun yet. It's a tidy systems demo, not a stealth game.** The systems are good (light, cover, meter, hearing, devices), but the one playable level is a 76-second, 24x16 corridor with two guards, one coin and nothing to read or choose.
- **Biggest problem: the failure loop is binary and unfair.**
  - Spotted means caught 0.5-2 s later.
  - Idling at spawn gets you caught in 22 s.
  - A takedown on a moving guard can't be done.
  - So there is no tension and no release, only "fine" or "restart".
- **The player is never told why or where.** There's no briefing in the game. The objective isn't marked, the keycard is drawn under a note, and the debrief is a score of 3400 with no meaning. Meanwhile the story prototype already holds all of it, unwired.
- **Detection is half readable:**
  - The meter, glyphs and HUD words are good.
  - But the cone lies about reach in the dark.
  - The HUD says "SUSPICIOUS" about your own coin.
  - Captions sit on top of the keys strip.
- **Sound is the cheapest big win.** The design is strong, but guards make no footsteps and the barks are synth blips captioned as full sentences.

## 2. Findings

Class: `polish` = the team applies it; `owner` = needs a yes.

| id | area | problem | evidence | fix | impact | effort | class |
|---|---|---|---|---|---|---|---|
| F1 | level | **The spawn is inside the corridor patrol's turnaround.** Waypoint (2,10) pauses 1.6 s facing west, straight at the spawn tile (1.5,9.5). A player who stops to read the controls is caught at tick 442 (22 s), crouched or not, with identical ticks on seeds 1, 2 and 3. | `r1-21-idle-at-spawn-caught.png`; idle soak: notice@335, spot@428, caught@442 | Move the spawn into a dark pocket out of every route's sight for at least 30 s, for example the stair landing or west of door-open-plan-w behind the cabinet at (0,7). Or move the waypoint to (5,10) facing north. Add the validator rule from A22. | high | S | polish |
| F2 | gameplay | **Spotted = lost.** After `spot`, the guard radios, chases and catches in 0.55 s (11 ticks) at 2 tiles and 1.9 s in the corridor. The 1.5 s sight grace means a long sightline is a death sentence. There's no search phase the player can survive, so near misses, breaking line of sight and hiding while hunted never happen. | `r1-14-spotted.png`, `r1-15-caught-beat.png`, `r1-end-1797465664641.png`; logs spot@162 → caught@173 | Only touch catches (sight grace off at normal). Losing sight for 1 s starts a search at the last known position. Cabinets and doors work while hunted. Catch reach stays 1.25 tiles. | high | M | owner |
| F3a | mechanics | **You can't sneak up on a moving guard.** The walking footstep is heard at 1.25 tiles, exactly the takedown reach (320 units). Crouch moves 0.8 tiles/s against a guard walking 1.9 tiles/s. In 3 tries on the patrol, the guard turned "curious" from the steps before E. The desk guard has a wall at his back, so he can never be taken from behind. | `s9`/`s10` logs: curious at 0.9 tiles; `r1-17-subdue-prompt.png` | Walk heard at 0.9 tiles, takedown reach 1.25. Add a sneak gait (stick half-tilt exists; also Alt) at 2.0 tiles/s, quiet within 0.6 tiles. Move guard-post 1 tile off the wall. | high | S | polish |
| F3b | mechanics | **The subdue hold (1.5 s) does not hold the target.** The guard keeps its routine, ends its 1.6 s pause, turns, breaks the hold and catches you. The subdue noise also makes the target curious mid-hold. It only worked on a civilian standing still. | `s10` log: subdue for 4 polls → curious → spot → caught; `r1-18-subdue-hold.png` (civilian, works) | Once a takedown starts from behind, the target is grabbed: no turning, no routine. Only another observer seeing it breaks the hold. Keep the hold as the risk window. | high | S | owner |
| F4 | npc/AI | **Bug: a knocked-out NPC still sees.** The KO'd civilian emitted `notice` and `witness` while being carried. Its cone is still drawn on the body, and the HUD went to ALERTING. | `r1-20-carry.png`; `s11` log `civ-break>notice civ-break>witness` after `knocked_out` | Senses skips observers whose Health is not alive. The renderer hides cones of downed and carried actors. Add a test in senses. | high | S | polish |
| F5 | UX/UI | **No objective marker.** The keycard sits on the same tile as note-keycard (7,1), so only the note icon shows and the keycard is invisible. The exit isn't listed until the book is taken. The mock's "Tab: where to go" isn't in the demo. | `r1-03-near-keycard.png`, `r1-01-demo-start.png` | Separate the note (1 tile away) from the keycard. Add an objective pin (diamond plus distance) on the map and on the screen edge for the current objective. Show "Escape: fire stair" greyed from the start. Bring the Tab overview into the demo. | high | S | polish |
| F6 | story | **The game has no story in it.** There's no briefing, no dossier, no document reading and no debrief receipt. The won card is a list plus "Score 3400". The prototype already has all of it with real soul: the stub book reading, the receipt with "THE GAP HAS NO LINE". The owner said "I don't know what the objective is". | `r1-end-a-won.png` vs `r1-40-story-8.png`, `r1-40-story-4.png` | Wire 3 screens from `packs/ui/story` into the demo: briefing (paused), document read on stub-book pickup, debrief receipt as the win card. | high | M | polish |
| F7 | UX/UI | **Briefing text over a live map.** In the mock the briefing card sits mid-screen while guards already move under it. The owner: "the text is on the front of the map, that makes no sense". | `r1-30-mock-c1-l2.png`, `r1-30-mock-c1-l1.png` | The briefing is a pre-mission screen with the sim paused, over the dimmed map (story step 4). Space begins. On "Count the exits" the exits get numbered. The text then collapses into the objective panel. | high | S | polish |
| F8 | UX/UI | **Overlapping text.** The caption strip sits on the keys strip at 1600x900. The objective panel covers the keycard desk row. The light-meter panel covers the BREAK ROOM label and the STORAGE label sits under the keys. | `r1-14-spotted.png`, `r1-15-caught-beat.png`, `r1-01-demo-start.png` | Captions go top-centre under the toast slot. The keys strip shows the first 30 s, then collapses to "F1 controls". The camera keeps a safe area so the player and target never sit under a panel. Room labels stay clear of panels. | med | S | polish |
| F9 | controls | **Kill is an unlabelled "second action", on R, which is also restart.** The keys strip says "R second action". Lethal sits one key from subdue and shares a key with restart. | `r1-18-subdue-hold.png` (prompt says Kill), keys strip in every shot | The strip says "R kill (hold)" only while a takedown prompt is shown. Restart becomes Enter only. Kill hold goes to 2.5 s with a red bar. | med | S | polish |
| F10 | UX/UI | **The HUD mixes "a guard is suspicious of a noise" with "you are being seen".** After a coin throw the HUD reads "? SUSPICIOUS" while nobody sees the player. Players panic at their own distraction. | `r1-07-coin-thrown.png` | The HUD stage shows only the meters on the player. A separate small line shows "1 guard investigating". | high | S | polish |
| F11 | controls | **Facing and interaction:** <ul><li>Facing always follows the cursor, and interact needs a ±60° facing cone. E on the keycard did nothing until the mouse pointed at it, and keyboard-only facing didn't follow walking.</li><li>The player glyph has two heading marks (triangle and ring tick) that disagree.</li></ul> | `r1-16-facing-after-w.png`; `s2`: E at (8.5,1.6) gave no prompt; with aim it gave "Took: manager's keycard" | <ul><li>Interact takes the nearest usable thing in reach within ±100° when there is only one candidate.</li><li>Facing follows movement after 1 s of no mouse motion.</li><li>One heading mark.</li></ul> Re-check against the demo fix slice. | high | S | polish |
| F12 | difficulty | **Harbour-4 rewards rushing and punishes patience.** The normal bot wins 80% in 25 s. The ghost bot wins 60% in 147 s. The reckless bot gets 10%, which the report still labels "too easy". | soak table (10 runs per style), hot tile (11,4) = 7 of 17 catches | With F1 and F3a in: give the careful route value. Make the dark north desk row a real cover lane, add a second lure (printer jam at (2,0) is placeable). Target: ghost ≥ 80%, normal ≤ 50%. Fix the soak verdict labels. | med | M | polish |
| F13 | level | **On harbour-full, 5 of 8 NPCs never see the player** (captain, guard-north, guard-office, guard-ring, civ-kitchen: "USELESS"). The reckless bot wins 100% in 22 s. | soak harbour-full, 6 runs per style; `r1-31-overview-harbour-full.png` | Re-route so every route crosses at least one objective path. Move the keycards off the trivial line. Add validator rule A22 (every NPC watches some shortest path). | high | M | polish |
| F14 | tech-feel | **Seeds do nothing on harbour-4.** Notice, spot and caught ticks are identical for seeds 1, 2 and 3. Every run is the same run, and the prototype's ±30% pause jitter is gone. | idle test across seeds | Seeded pause jitter (±25%) and route start phase from the mission seed. A new seed on each restart; keep `?seed` for repro. | med | S | polish |
| F15 | mechanics | **The coin is short and self-defeating.** The guard walks 2 tiles, pockets your only coin within about 3 s, and walks back along the line you wanted. Your one tool is gone. | `s4` log: landed → pickup → return → patrol in ~3 s; `r1-08-guard-at-coin.png` | <ul><li>The guard looks around 3-4 s at the spot before pocketing.</li><li>The guard pockets only if it walks within 1 tile.</li><li>Place 2 more coins or cans in harbour-4.</li><li>Toast "Guard kept your coin" with where.</li></ul> | med | S | polish |
| F16 | audio | **Barks are synth sawtooth blips ("a rising hm?") while captions quote full sentences** ("Hey! Stop right there!"). There's one recipe per state, so every guard says the identical blip every time. | `sounds.json` bark.curious / bark.chase; caption in `r1-14-spotted.png` | Either captions become non-verbal ("Kestle: [startled]"), or build a murmur voice: formant-filtered noise syllables, 6 variants per state, pitch per character. | med | M | polish |
| F17 | audio | **Guards make no footsteps.** SOUND.md: "the sim emits footstep noise for the player only". The footsteps note in sounds.json claims audible guards. "Hear the patrol before you see it" is the most important stealth sound and it's missing. | SOUND.md "Not covered yet", sounds.json footsteps.note | Hearing emits NPC footstep noise flagged player-only (other NPCs ignore it). The listener plays it at -3 semitones, x1.15. Draw a faint ring too (H5). | high | S | polish |
| F18 | audio | **One music track for the whole game.** Tension follows any observer's stage, so your own coin raises the music. There's no music for the briefing, debrief or menu. | sounds.json `musicTrack: prologue.harbour4`, `tension.byStage` | <ul><li>Tension reads only the meters on the player (same rule as F10); investigating a noise caps at 0.2.</li><li>One variant per chapter from the same generator: root, mode, lead timbre.</li><li>Briefing and debrief cues: the "night" layer only.</li></ul> | med | M | polish |
| F19 | audio | **Coverage holes:** <ul><li>No producer for `~stage` alerting, `read` or `zone_entered`.</li><li>No cue when a meter crosses a pip.</li><li>No relief cue when a hunting guard gives up (only `sting.lost` on lost sight).</li></ul> | EVENTS.md "none yet"; SOUND.md last line | Emit `read` from notes and terminals. Stage events from senses. Add a soft "pip tick" and a "stand down" exhale on search end. | low | S | polish |
| F20 | visual | **Every interactable is the same glowing amber square.** In c1-l1, 6 identical note icons glow at once, and key, note, switch and objective can't be told apart at a glance (the owner already flagged keycards lost on desks). | `r1-30-mock-c1-l1.png`, `r1-01-demo-start.png` | One silhouette per purpose: card with a notch (key), folded paper (note), toggle (switch), diamond (objective), arrow-door (exit). Only the objective and the next step pulse; plain notes are static and dimmer. | med | S | polish |
| F21 | visual | **Rooms read as a floor-plan printout, not a place.** Big dark floors with one flat tint, grey-blue props. At overview, characters are tiny dots. Light pools are the only texture. | `r1-31-overview-harbour-full.png`, `r1-31-overview-c1-l2.png` | Low-alpha floor materials per zone kind: carpet weave, tile grout, raised-floor plates, concrete speck. Warmer, crisper lamp pools. Prop tops a step lighter than the floor. Characters +15% at overview zoom. | med | M | polish |
| F22 | UX/UI | **The cone doesn't show what the guard actually sees in the dark.** Sight = range × (0.3 + 0.7 × light). I stood 4 tiles in front of the desk guard, inside his drawn cone, for 8 s and nothing happened. The cone says danger, the game says safe, so players learn to distrust the cone. | `s5` run at (9.45,4.57), `r1-05-crouch-openplan.png` | Each cone ray is drawn at full alpha up to its effective lit reach, then faint to full range. | high | M | polish |
| F23 | level | **The c1-l1 spawn stands next to a stair icon identical to the exit stairs** ("LIFT LOBBY"), while the objective says "Leave by the fire exit". It reads as the exit. | `r1-30-mock-c1-l1.png` | Give the lift its own icon (closed doors, no glow). Exits always get the EXIT label and the exit colour. | low | S | polish |
| F24 | level | **In c1-l2 "Dead Hours", "Take the access log from the server rack" sits among ~30 identical racks** with no target marker. The owner asked what the objective is. | `r1-31-overview-c1-l2.png`, `r1-32-after6s-c1-l2.png` | The target rack gets the objective pin and a unique LED colour. The briefing line names it ("east row, the one with the amber light"). | high | S | polish |
| F25 | UX/UI | **The menu disagrees with the game.** "New contract: Open Plan" while the playable job is Carbon Copy. "0 of 18 stars" counts levels that don't exist. The backdrop is a generic 4-room box, not the game look. | `r1-42-menu-1.png` | New contract = the first unfinished playable level. Stars count playable levels only. The backdrop is the dimmed harbour-4 map with a moving cone. | low | S | polish |
| F26 | UX/UI | **The pause card is bare.** It has only "Esc to go on" and the crouch mode: no restart, objectives, controls or settings. | `r1-24-pause.png` | Add Resume, Restart, Objectives (with the briefing text), Controls, Settings and a Sound slider. | med | S | polish |
| F27 | UX/UI | **The caught card doesn't say who or how.** "A guard got hold of you." The map behind is dimmed and the catcher isn't marked. | `r1-end-1797465664641.png`, `r1-21-idle-at-spawn-caught.png` | Freeze-frame with a ring on the catcher and its cone, plus one line: "Kestle saw you in the lit corridor (1.5 s)". One tip from a small table keyed by cause. | med | S | polish |
| F28 | level | **The manager side door (14,2) is unlocked**, so the keycard is optional if you slip 2 tiles past the desk guard. That's a good risky route, but nothing signals it, and the dossier says "Manager's office is locked". | `r1-23-side-door.png`; `s16`: open without the key, guard-post curious | Keep it as the deliberate loud route: the door creaks (noise 2 tiles). The dossier hints "the side door sticks". | low | S | polish |
| F29 | npc/AI | **No consequences.** The KO'd civilian woke after ~88 s and did nothing: no report, no search. A body left in the open is never found on harbour-4 unless someone walks over it. | `s11` log: `woke`, then silence; `r1-22-after-wake.png` | On waking: state "shaken", walk to the nearest guard, `report` (exists for civilians), and that guard searches the area. Guards wake into search (design rule). | med | S | polish |
| F30 | story | **Character chatter is written** (Brannock "Forty-one steps…", Kestle, Noor) **but the demo captions say "Guard: …" with generic lines.** The names and personality are lost. | `r1-40-story-6.png` area 7 vs `r1-14-spotted.png` | Captions use the character's name. Calm guards within 6 tiles play one chatter line from `content/story/chatter` every 40-60 s as a caption, with a speech-bubble glyph. | med | S | polish |
| F31 | UX/UI | **The interact prompt switches target every frame while moving.** Passing a guard next to a note, E read the note instead of subduing. | `s9` log `interact:read` | While a takedown is valid it locks the prompt for 0.3 s after you stop. Show both targets when two are in reach. | low | S | polish |
| F32 | visual | **The story prototype's debrief receipt is clipped at 1600x900** (the fee lines are cut off). | `r1-40-story-8.png` | The receipt scrolls or scales to fit the viewport height. | low | S | polish |
| F33 | gameplay | **Harbour-4 has nothing to choose.** One coin, one light switch nobody needs, cabinets nobody needs, one route that works. The "I'm a ghost" fantasy needs at least two real routes and one tool combination (lights off + coin, body + cabinet). | whole run: won in 76 s with 2 stars without touching a switch or cabinet | Short term: F12 changes. Make the demo two levels, harbour-4 as the tutorial plus c1-l2 as the real test (see owner Q8). | high | M | owner |

## 3. Top 8 to fix in round 1

The fixes are grouped by owning area, so each agent stays in its own paths.

**npc/AI** (packages/npc, packages/senses)
1. F4: knocked-out and carried NPCs are blind, and their cones are hidden. With it, F29: a woken NPC reports and the guard searches.

**combat/actions/input** (packages/combat, actions, input, demo input glue)
2. F3a and F9:
   - Hearing below takedown reach, and a sneak gait faster than a guard's walk.
   - The kill key is labelled only on the prompt, and restart is decoupled from R.
   - With them, F11: interact without exact facing, and one heading mark.

**render/HUD/client** (render-canvas2d, packages/client, apps/web HUD)
3. F10 + F22: the HUD stage shows only the player's own exposure, and cones are drawn to their effective lit reach.
4. F5 + F8:
   - An objective pin with an edge arrow.
   - The keys strip collapses after 30 s.
   - Captions move top-centre.
   - A camera safe area.

**levels/maps** (game/maps, tools/maps, content/levels)
5. F1 + F14 + F15:
   - A safe spawn.
   - Seeded patrol jitter.
   - Keycard and note split.
   - 2 extra throwables.
   - The coin look-around time.
6. F13 + F24: re-route the useless harbour-full NPCs, and pin the c1-l2 target rack.

**audio** (packages/audio, content/audio)
7. F17 + F16: guard footsteps via the player-only noise flag; barks become a murmur voice or non-verbal captions.

**story/UI-shell** (packs/ui, packages/shell, demo screens)
8. F6 + F7:
   - The paused briefing screen.
   - The stub-book document read.
   - The debrief receipt as the win card, using story prototype screens 4, 5 and 8.

Not in the top 8, but cheap, for whichever agent has room: F26, F27, F30, F20.

## 4. Owner questions

1. **F2, the escape window.** Spotted no longer means instant loss: only a touch catches, breaking sight for 1 s starts a search, and hiding works while hunted. Yes or no? *Recommend yes.* It's the biggest fun gain available, and every praised stealth game has this tension and release.
2. **F3b, the grab.** Once a takedown starts from behind, the target can't turn; only another observer seeing it breaks the hold. Yes or no? *Recommend yes.* Today the takedown is a coin flip that punishes the player for using it.
3. **A7, rewind on caught.** Rewind 10 s instead of a full restart, on easy and normal only. It costs no star, but the receipt notes it. Yes or no? *Recommend yes.* The deterministic sim makes it nearly free.
4. **A17, surfaces carry noise.** Carpet quieter, tile normal, raised floor and metal louder, drawn as floor materials. Yes or no? *Recommend yes.* Sound already tells the surfaces apart; this makes it a choice.
5. **A25, world memory.** Guards remember changes (door left open, lights off, a missing coin) for the rest of the mission, become wary, and take one checking detour. Yes or no? *Recommend yes, small:* the prototype's "wary" state.
6. **A35, camera look-ahead.** The camera leans up to 2 tiles toward the cursor, with a slight zoom-out while standing still. Yes or no? *Recommend yes.* It's the view, so it's your call.
7. **A37, door peek.** Hold E at a closed door to see cones and light through it for 2 s; peek already exists as a verb in the entity table. Yes or no? *Recommend yes.*
8. **F33, demo scope.** Make the demo two levels: harbour-4 as a tight tutorial, then c1-l2 "Dead Hours" as the real test. Yes or no? *Recommend yes.* Harbour-4 alone can't carry multiple routes.
9. **A21, a moving NPC in c1-l1.** Add one harmless cleaner to c1-l1, a civilian who only reports, so the first level teaches cones without a fail state. This adds cast to the story. Yes or no? *Recommend yes.*
10. **A27, persistence across contracts.** Lethal or loud play carries into the next contract (one extra guard, plus the "file is longer" line), which ties play style to the ledger theme. Yes or no? *Recommend yes, but from chapter 2.* Not in the demo.
11. **A8, saved runs and ghost replay.** Your best run is saved as inputs plus seed and can be watched, or raced as a translucent ghost. Yes or no? *Recommend later,* after the campaign loop. The groundwork already exists.

## 5. Additions

Ranked by fun gained per unit of effort, highest first. Each class follows the rule above.

| rank | id | addition | area | effort | class |
|---|---|---|---|---|---|
| 1 | A1 | **Sound you can see.** Faint expanding rings for guard footsteps, doors and devices heard through walls, plus edge pings for off-screen sounds. Ring size equals how far the noise carries. | render, audio | S | polish |
| 2 | A2 | **Last-known-position marker.** When a guard loses you, a faint player silhouette marks where it will search. It's the clearest way to read the escape window in F2. | render | S | polish |
| 3 | A3 | **"Count the exits" as a beat.** On briefing start, each exit on the paused map gets a number and a short tick. The motif is shown, not told. | story-UI, render | S | polish |
| 4 | A5 | **Near-miss juice.** When a meter drains from above 80% without a spot: 0.25 s slowdown, a heartbeat thump and a soft exhale sound. Off with reduced motion. | client, audio | S | polish |
| 5 | A20 | **"Seen by" line.** While a meter fills, a thin dotted line runs from the guard's eye to the player, so you can read which guard sees you at a glance. | render | S | polish |
| 6 | A29 | **Lantern as the hint voice.** Idle 30 s, or fail twice at the same spot, and Lantern says one dry line from story data ("Stair door. Read the sign, then ignore it."). | story, demo | S | polish |
| 7 | A12 | **Guards as people.** A name tag on hover or near, and one trait icon (sharp-eyed, headphones, slow) that matches its numbers. Traits exist; show them. | render, npc | S | polish |
| 8 | A9 | **Throw preview.** Holding F shows the arc, the landing ring and which guards will hear it (`planThrow()` exists). | client | S | polish |
| 9 | A18 | **Palette split.** Interactables move to teal or cyan. Amber and red stay danger only (cones, alert). This removes the amber clash QA measured at ΔE 7. Locked doors get their own magenta, not guard red. | art tokens | S | polish |
| 10 | A24 | **Anti-frustration.** After 3 fails in the same 3-tile area, offer a hint or a one-step easier detection for that run, never silently. | demo, design | S | polish |
| 11 | A22 | **Level guardrails in the validator:** <ul><li>No route sees the spawn in the first 30 s.</li><li>Every NPC watches part of some shortest path.</li><li>At least 2 routes to the objective.</li><li>At least 1 refillable lure.</li><li>Soak targets: ghost ≥ 70%, reckless ≤ 30%.</li><li>The player can never lose all lures for good.</li></ul> | tools/maps, bots | S | polish |
| 12 | A19 | **Juice pack:** <ul><li>Door swing with a dust tick.</li><li>Coin arc with a shadow and bounce.</li><li>KO slump and a short drag trail.</li><li>Guard head-snap with a pop-in "!".</li><li>One soft red edge pulse on spotted (QA P3 limits).</li><li>Light switch flicker-on.</li></ul> | render | M | polish |
| 13 | A11 | **Light and shadow under doors.** A closed door leaks a strip of the room's light and moving shadows when someone walks behind it. | render | S | polish |
| 14 | A34 | **Audio tension details:** <ul><li>Muffled room tone behind closed doors.</li><li>A heartbeat when a guard comes within 2 tiles while you're hidden.</li><li>A pocket-rustle when a guard keeps your coin.</li></ul> | audio | S | polish |
| 15 | A36 | **Caught replay.** The caught card plays the last 3 s from the catcher's side (deterministic replay). Builds on F27. | client | M | polish |
| 16 | A26 | **NPC routines with timing windows.** Noor walks to the coffee machine every 60 s. Guards swap at a shift change at 2:00 (the story's "they have a rhythm"). Data only. | levels, npc data | M | polish |
| 17 | A15 | **Contract remix by seed.** The keycard on one of 3 desks, the desk guard at one of 2 posts, the lure set varies. The briefing states it ("the keycard moved desks"). | levels | M | polish |
| 18 | A16 | **Audit marks (optional challenges):** no doors left open, no lights touched, nobody moved, under par. Shown on the receipt as pencil ticks (story prototype style). | design, story | M | polish |
| 19 | A14 | **Post-mission map.** The route you took, where each guard saw you, and where it would have caught you. | client | M | polish |
| 20 | A21 | **Contextual teaching.** Owned by the tutorial director: first cone, first dark tile, first closed door, first noise ring, each a one-line hint shown once (cast change in owner Q9). | tutorial, story | M | owner (Q9) |
| 21 | A17 | **Floor materials that matter for noise** (owner Q4). The visual part of F21 is polish either way. | art, senses | M | owner |
| 22 | A23 | **Dev safety nets:** <ul><li>An F3 debug overlay with meters, routes, hearing radii and states.</li><li>The last 60 s of input auto-saved on every caught and win as a repro file.</li><li>A one-click "open in headless" replay.</li></ul> | client, headless | M | polish |
| 23 | A28 | **Accessibility beyond QA:** <ul><li>A "tactical pause": pause and pan the camera, read cones and routes.</li><li>A "show all hearing radii" hold key.</li><li>A safe-path hint on easy (dim green dots along a ghost route the bot found).</li><li>Patterned alert cone (QA V5).</li></ul> | client, ux | M | polish |
| 24 | A4 | **Route preview.** Hold Q to see each guard's next 10 s of path as a fading dotted line. It suits the owner's "see everything, puzzle style" call. | render, npc | M | polish |
| 25 | A10 | **Lights as a tool.** Switching a room off sends one guard to fix it, along a visible route. Fuse box in c1-l2. Both rules exist; levels must make them the best route once per level. | levels | S | polish |
| 26 | A38 | **Throwable variety.** Coin (2 tiles, pocketed), can (3 tiles, rolls), bottle (4 tiles, breaks, called in). The data exists in distractions.json; place them. | levels | S | polish |
| 27 | A7 | **Rewind on caught** (owner Q3). | client | M | owner |
| 28 | A25 | **World memory and wary guards** (owner Q5). | npc | M | owner |
| 29 | A35 | **Camera look-ahead** (owner Q6). | client | S | owner |
| 30 | A37 | **Door peek** (owner Q7). | actions, render | M | owner |
| 31 | A8 | **Run replays and ghost race** (owner Q11). | client, shell | L | owner |
| 32 | A27 | **Play style persisting across contracts** (owner Q10). | design, story | M | owner |

## Sources (genre research)

- Nels Anderson's stealth rules (Mark of the Ninja): https://www.pcgamer.com/uk/stealth-game-design-mark-of-the-ninja/ and https://www.gamedeveloper.com/design/reinventing-stealth-in-2d-with-i-mark-of-the-ninja-i-
- Failure spectrum and recovery: https://www.pcgamer.com/au/metal-gear-solids-failure-spectrum/ and https://www.gamedeveloper.com/design/lesson-the-problems-of-modern-stealth-design-and-how-invisible-inc-solves-them
- Fair detection as information: https://bugnet.io/blog/how-to-design-a-stealth-system-that-feels-fair
