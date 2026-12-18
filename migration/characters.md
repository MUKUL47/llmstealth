# Characters

Source: `content/story/characters/*.json` (c1-l3 added civ-osgood; round 3: each carries a "never" word list; Noor and Kestle gained calm lines), `content/story/LEDGER.md`, `content/story/WORLD.md`, `content/story/missions/harbour-4.md`, `team/missions/CAMPAIGN-BIBLE.md` (casts for planned missions), `content/audio/SOUND.md` (voices). Rule: guard and NPC voices are wordless murmurs (no real speech, no TTS); words show in bubbles and captions (owner, 2026-12-17).

## Story cast (no body in the game)

| Who | Role | Notes |
|---|---|---|
| Tally | the player, operative of the Halyard Office, callsign only | ex-auditor, patient, dry, counts exits before coffee. No voice, no face on screen; one dry line per card at most; pencil notes in a hand font. |
| Lantern | contract officer, the only voice of the agency | calm, evasive, never lies, omits. Speaks in cards and 3-5 radio lines per level (text); in the prologue also the tip radio cards. Never states a finding in a debrief (round 3). Never an entity on a map. |
| Gil Haskett | Tidewell facilities manager | absent; his stub book is the prologue's item |
| Ansel Veyne | Tidewell compliance chief | target of chapter 4; tired, polite, signs under duress |
| Odile Fenn | designer of the grid machine | held at the relay station; escorted in chapter 5; dry, analytical, slow |
| R. Penhale | records holder, floor 4 | absent; the c1-l1 end card is his desk at 08:00 |
| "A. Corran, Grid Planning" | the chapter-2 approver | a bare desk with a plastic plant (c2-l2), then a tone on a line (c2-l3): the machine's account SVC-07 |
| The other Office operative | a second Halyard Office operative | never met; seeded by traces from Open Plan on; becomes Last Signal's hunter |

## Characters on maps (built)

| Id | Name | Role | Level | Traits | Voice (murmur pitch) | Look/behaviour cue |
|---|---|---|---|---|---|---|
| g-kestle | Kestle | guard | prologue | veteran, still, sharp-eyed | -5 semitones, low and slow | sits/stands in the side doorway all night |
| g-brannock | Brannock | guard | prologue | methodical, slow, distracted | generic profile | counts his steps, stops to look at nothing |
| civ-noor | Noor | civilian (IT contractor) | prologue | headphones, tired, witness | +7 | noodles, laptop, headphones leaking a beat |
| civ-mags | Mags | civilian (cleaner) | c1-l1 | humming, unbothered, loyal to the rota | +6 | hoover, hums, reports but nobody to report to |
| g-marrow | Marrow | guard | c1-l2 | veteran, calm, dry | -6 | slow; "the violet one blinks out of time" |
| g-pike | Pike | guard | c1-l2 | rookie, jumpy, chatty | +5, rate 1.35 | third week, jumps at the air con, looks for his torch |
| g-sable | Sable | guard, night supervisor | c1-l3 | by-the-book, careful, senior; never says "probably", "maybe", "whatever" | -2, clipped, rate 1.08 | runs the roll call every three minutes, writes everything down, watches the vault open at 04:00 and signs inside |
| g-teague | Teague | guard, rover | c1-l3 | lazy, curious, snacker | -6, slow, a little breathy | gives vending machine 2 a full minute before the shift change; sweeps the stacks after it; the late breaker fixer |
| g-lowell | Lowell | guard, desk | c1-l3 | nervous, new, afraid of the dark | +4, quick | desk, then a chair by the vault; retreats to the lit desk when the anteroom goes dark |
| civ-osgood | Osgood | civilian, van driver (witness) | c1-l3 | punctual, smoker, incurious; never says "sorry", "please" | -10, formant 0.84, rate 0.82, with a rasp (breath 0.3) | one cigarette a stop, turns between the ramp and the gate, into the cab at 04:05, wheels at ten past; never asks what he carries |

Each named character has calm, suspicious and alert lines (up to 70 characters), picked 2 in 3 from their own voice, the rest from shared pools; no repeats until exhausted. A suspicious line may never claim sight (the guard has not seen the player yet); since loop 2 (2026-12-18) the 3D client also cuts such claims below alert (audio.md "Bark gate"). Lowell's suspicious line "Who's there? I can see you. I can't see you." was rewritten to "Who's there? Come out where I can see you."

## Written (chapter 2, no map yet)

| Name | Role | Level | Traits | Voice |
|---|---|---|---|---|
| Ashby | guard (straightens every sign) | c2-l1, c2-l3 | bored, punctual, tidy | |
| Corwin | guard (knows which lifts lie) | c2-l1, c2-l2 | gruff, sleepy, loyal | |
| Vane | guard (counts calls as they ring) | c2-l3 | sharp, quiet, suspicious | |
| Captain Rudd | captain (stops anyone unfamiliar for a 3 s check) | c2-l2 | stern, fair, methodical | |
| Dena Quill | civilian, badge desk (sees through the lanyard within 3 m) | c2-l2 | tired, precise, kind | +8 |
| Bell | civilian, night cleaner with a notebook | c2-l2 | invisible, observant | +4, slow |
| Merrin | operator, switchboard (2-minute check-ins; the player impersonates him) | c2-l3 | anxious, by-the-book, chatty | +6 |
| Skiff | drone, roof survey (blind on one side) | c2-l3 | patient, quiet | no voice |
| clerks x6 | civilians, HR office | c2-l2 | | generic profiles |
| Oduya | civilian, night clerk, floor 3 (logged alone on shift; the c2-l1 uncounted line, LEDGER.md) | c2-l1 | | |

## Planned (chapters 3-5, from the campaign bible)

| Who | Mission | Note |
|---|---|---|
| 2 tunnel technicians | c3-l1 | on a work order, fix tampered cameras |
| unseen camera operator | c3-l1 | voice only |
| the operator (PA voice) | c3-l2 | smug, bored; talks to the intruder over the PA |
| 4 shutter-bound guards | c3-l2 | |
| plant chief (clipboard) | c3-l3 | civilian, raises clock steps |
| 6 masked guards + 2 reinforcements | c3-l3 | masks narrow their cones |
| junior plant worker | c3-l3 | wants to leave |
| the host (knows the list), door staff x2, seating guard | c4-l1 | |
| guests x20 in groups | c4-l1, c4-l2 | crowd, gossip by group |
| Veyne | c4-l2, c4-l3 | VIP with routine and stops |
| 2 bodyguards (one by the book, one bored) | c4-l2, c4-l3 | formation at 2 and 5 m; rear checks behind every 15 s |
| security captain, bartender, waiters | c4-l2 | |
| stage manager, stage crew, kitchen guard | c4-l3 | |
| guard knots (bickering pairs), fence captain | c5-l1 | |
| 2 hunting drones | c5-l1, c5-l3 | searchlights |
| cell guards x2, locker clerk, ring patroller | c5-l2 | strict count |
| Fenn | c5-l2, c5-l4 (radio in c5-l3) | escort; cannot run more than 3 s |
| the Office's cleanup crew (6, in 3 pairs, polite, working from a handwritten list of your traces) | c5-l3 Day Rate | a crew lead reads your old traces into a recorder |
| Kestle on the day desk | c5-l3 | blamed for chapter 1; the uncounted line |
| day staff (8, small groups, report) | c5-l3 | lunch-hour crowd |
| the hunter | c5-l4 | the other Office operative; silent, patient, tracks by noise and last-seen |
| reinforcement squads | c5-l4 | waves at 20 s and 40 s |

## Roles in the engine

player, guard, captain, civilian, vip, operator, drone (Lantern is never an entity). Traits vigilance, curiosity, courage, discipline, chattiness, 0..100.

## 3D notes

In 2D every person is a top-down figure about half a tile across (art round 3): dark fill, bright role rim, one silhouette per role (the player's hooded teardrop head, the guard's cap brim and torch, the civilian's shoulder strap and bag). These role silhouettes are worth keeping in 3D: hood, peaked cap with torch, bag. In 3D each needs a body, outfit and face. Named characters only need to be distinguishable at a glance and by silhouette (Kestle's stillness, Brannock's pace, Pike's jitter), so a shared rig with outfit, head and colour variants covers most of them. See asset-inventory.md for counts and tiers.
