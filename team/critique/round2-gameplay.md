# Critic round 2: gameplay and mechanics (2026-12-17)

What I played: the build in `game/apps/web/dist` (10:15), copied out and served on 127.0.0.1:8821. I drove headless Chromium with real keys and mouse (WASD, Alt sneak, Shift run, C, E tap and hold, R, F, Space steer, Backspace and Enter on the caught card). I read state only through `?harness` (`__demo.pos`, `session.events`) to log ticks; every action went through the keyboard path.

Runs, per level:
- **harbour-4 (Prologue):**
  - patient ghost: won, 2 stars, 3 rewinds, 05:14;
  - reckless: 2 runs, caught both times at the manager door;
  - aggressive: 4 takedown attempts, 0 successful;
  - 3 escape-window tests.
- **harbour-4b:**
  - lights-out ghost: got in and took the book, then stuck in the office with Kestle back in the side door;
  - reckless: 2 runs, both caught at the keycard;
  - one takedown attempt.
- **c1-l2 (Dead Hours):**
  - ghost (fuse route): won 3 stars on seeds 7 and 8, in 65 s and 57 s;
  - ghost (hide and wait): 1 run;
  - aggressive: won with 2 stars (subdue, drag, hide body);
  - reckless: 7 runs, 7 caught.
- **c1-l1 (Open Plan):**
  - sprint: won, 1 star;
  - chip sweep: won, 3 stars in 87 s.
- **shapes-demo:** won using Space steering only.

Shots: `team/critique/shots/r2-gameplay-*.png`. Tick numbers are sim ticks (20 per second). Scratch drivers: `/tmp/claude-1000/s/849064033906/scratchpad/gameplay/`.

## 1. Verdict

- **Better than round 1: a stealth loop exists now.** Peek, door memory, fix errands, the grab, hiding and rewind all work in the real build. But the minute-to-minute game is two switches, not a curve. At range the meter is a slow, forgiving fuse (1.3 to 5.8 s from notice to spot). Up close it is instant death: all 19 catches that followed a spot came ≤ 1.1 s after it, and 7 more catches had no spot at all.
- **The player has almost no verbs that pay.** You can't close on a walking guard. The prologue's two guards are effectively immune to takedowns. There is one coin per level. The one strong lure, Dead Hours' fuse box, solves the level outright: 3 stars in 57 to 65 s, zero notices, on two seeds.

**Score: 4 / 10** against Mark of the Ninja, Thief, Invisible Inc and Hitman. The systems are honest and readable. What is missing:
- choices with costs;
- a fair close-range beat;
- a toolset you can improvise with.

## 2. Round-1 check (my area)

| finding | status | evidence |
|---|---|---|
| F2 escape window | **half** | Touch-only catch and lost_track → search exist: a guard searched the last-seen point after `lost_sight` at 4448 and was back on patrol at 5391 (harbour-4). But in all 26 browser catches, spot → caught was 1 to 22 ticks (median 4, about 0.2 s). The guard closes during "curious/investigate" before the spot, so after a spot at ≤ 2 tiles there is no window. I never got a real chase going after a spot. Tests cover it (`npc/test/round1.test.ts`); live play doesn't produce it. |
| F3a sneak up on a moving guard | **half** | Walk is heard at 0.9 tile, below the 1.25-tile reach. But the closing speeds are walk 31 vs guard 24 = 0.55 tiles/s, and sneak 26 = 0.16 tiles/s. A chase from 5.5 tiles behind (harbour-4, tick 840) was still 0.9 tiles short when the guard turned at 995 and caught me at 1015. Takedowns work only as an ambush at a pause (Marrow, 1135 → `knocked_out` 1166). |
| F3b grab | **fixed** (light test) | Marrow stayed at rot 0 through the whole 1.5 s hold (`c1l2-aggr-01-after.png`). The hold ended inside his 3 s pause, so I did not prove the grab beats a routine turn. |
| F4 KO'd NPC sees | **fixed** | Marrow KO'd at 1166 emitted no sight or notice until the win at 2571. |
| F9 kill key | **fixed** | The prompt reads "GUARD · E Subdue (hold) · R Kill (hold)". Restart is Enter only. |
| F10 HUD mixes noise and sight | **fixed** | After the coin, the HUD stage stayed blank and a separate line read "1 guard investigating" (harbour-4, ticks 137-193). |
| F11 facing and interact | **half** | See G6 and G8: four desk pickups out of reach from the adjacent tile, and no door prompt at 0.53 tiles when facing along the wall. |
| F15 coin | **half** | Kestle looks around 3.5 s and pockets at 246 (5.7 s after landing). But he stopped 0.97 tiles short and moved 1 tile total. Still 1 coin per level. No cans, although the Dead Hours brief promises them (G12). |
| F22 cone vs dark reach | fixed (visual) | Cones are cut where light drops (`h4-ghost-01-at-keycard.png`). Marrow walked within 4.4 tiles of me in the dark electrical room and never noticed me (991-1096). |
| F29 consequences | **half** | Door memory is real and strong. The corridor guard closed the manager door I left open (5047) and checked door-open-plan-w (344). But a vanished guard costs nothing (G11). |
| F31 prompt target switching | **half** | Aiming at the cabinet with the light switch adjacent gave "LIGHT SWITCH", and E switched the lights off (991) instead of hiding me (G9). |
| F33 nothing to choose | **half** | 4b adds a working lights-out route: Kestle walks to the switch and I got into the manager's office unseen (644). Harbour-4 still has no viable takedown and one coin. Dead Hours collapses to one trick (G4). |
| A7 rewind | **built, works** | Exact 10 s replay (caught at 4538 → back to 4338; with no new input the same catch at 4538 again). Enter on the caught card = Rewind. The card hides the cost (G15). |
| A25 world memory | **works** | Open doors, lights off and the fuse all draw a check and a 160-tick search (5047-5207, 1096-1312). |
| A37 door peek | **works, one conflict** | Hold E ≥ 0.4 s peeks for 2 s through closed doors and shows the guard behind (`h4-ghost-03-peek.png`, `h4-ghost-15-peek-hall.png`). On a locked door the hold also peeks, so "E Unlock" fails (G7). |

## 3. New findings

| id | area | finding | evidence | fix proposal | severity | size | class |
|---|---|---|---|---|---|---|---|
| G1 | detection | **Bumping an unaware guard ends the run.** 7 of 26 catches had no `spot`, and 2 of those had no `notice` either. Running past a guard who never saw you is instant loss, so reckless play can't become a chase. | c1-l2 reckless seeds 8 and 9: `caught` at 213 and 195 with no notice; 4b: notice 234 → caught 239 (no spot); harbour-4: notice 528 → caught 532 | A touch from an unaware or curious guard = instant spot plus a 0.4 s turn beat, no catch. Only chase or detain states catch. | high | S | owner |
| G2 | takedown | **You can't close on a walking guard.** Takedowns only happen as ambushes at pauses of 1.6-4 s, and you have to be pre-placed for them. That is a timing puzzle, not a verb. | Chase from 5.5 tiles behind: still 0.9 tiles short when the guard turned at 995, caught at 1015 (harbour-4). The only success was an ambush from a cabinet at Marrow's pause (c1-l2, 1135-1166). | Sneak 30 u/t (closing 0.5 tiles/s, still silent), or a 0.5 s silent close-in lunge from ≤ 2 tiles behind. | high | S | owner |
| G3 | level/takedown | **Kestle (harbour-4) is effectively immune to takedowns.** His post is against a wall. He faces W 4 s, S 2 s, W 4 s, N 2 s, and his turns sweep through 135° and 225°, which covers the only blind diagonal. The coin moves him 1 tile. | Two diagonal approaches, both caught: sight 1147 → caught 1177; sight 998 → caught 1165. Coin: walks to (13.5,5.5) only, pockets at 246. `h4-aggr-04-coin.png` | Post 1 tile off the wall at (12,4). Add one 6 s back-turned beat per loop, for example facing the side-door note N. The coin should make him walk to it (stop at 0.5 tile). | high | S | fix |
| G4 | lures/balance | **Dead Hours' fuse is a one-button solve, and every lure empties the map.** After the cut, one guard walks the long way to the box and the other keeps his loop past a dark, empty hall. In 4b the light switch pulls both guards (Kestle investigates, Brannock fixes at 570). | Seed 7: cut 188, log 848, won 1308, 3 stars, 0 notices. Seed 8: cut 200, log 601, won 1155 (57 s). Par is 180 s. | The fixer radios. The other guard posts at the target for the cut's duration ("guard the valuables"). A second cut makes both search. The fixer comes through corridor-2, the player's path. Lights off pulls one guard, never two. | high | M | fix |
| G5 | detection feel | **Two-speed meter, no tension curve.** At 3-4 tiles the build-up is slow and forgiving. At ≤ 2 tiles it is instant. The sweet middle (near miss, duck, break line of sight) almost never happens. | notice → spot: 5.8 s (standing still in the lit hall, 4410-4526), 4.4 s (Kestle, 1055-1143), 3.5 s (Marrow, 2348-2418), 1.25 s (222-247). spot → caught: ≤ 22 ticks in all 19 spot-led catches. | With G1: a 0.4 s reaction beat on spot (guard freezes and radios). Distance fill curve steeper between 2 and 4 tiles (×2.2 at 2 tiles, not ×1.5). Retune so standing lit at 3 tiles really spots in about 3 s, as the freeze ruling says. | medium | S | fix |
| G6 | interact | **Desk pickups are out of reach from the next tile.** Pickup and terminal range is 256 (exactly 1 tile), so you have to push into the desk. | No prompt at 1.07 (harbour-4 keycard), 1.03 (stub book), 1.14 (c1-l1 keycard), 1.03 (data drive), 1.08 (server terminal). `h4-ghost-01-at-keycard.png`, `c1l1-02-keycard.png` | Pickups, notes, terminals and switches get range 320, the same as cabinets. | medium | S | fix |
| G7 | interact | **Holding E on a locked door peeks instead of unlocking.** The prompt says "E Unlock". I held it for 3 s in Brannock's view. The door stayed locked and he noticed me. | harbour-4: E held 4384 → `peek`, no `door_unlocked`. Tap at 4385 worked. notice 4410. | With the key in your inventory, tap or hold unlocks. Show a second line, "hold: peek". | medium | S | fix |
| G8 | interact | **The door prompt needs facing.** Next to a door (0.53 tile) while facing along the wall: no prompt, and two E presses did nothing. Keyboard-only players hit this every time they walk along a wall to a door. | harbour-4 (3.6,8.48), rot 0: `prompt()` null; 2 presses, 0 `interact` events | Doors within 0.75 tile are always targetable (widen the "under" radius for edge entities). | medium | S | fix |
| G9 | interact | **The cursor doesn't pick the target.** Aiming at the cabinet with a switch 1 tile away gave the switch, and E turned the lights off. | c1-l2 at (4.88,8.48): prompt "LIGHT SWITCH", `lights_switched` at 991 | When the mouse moved in the last second, prefer the interactable nearest the cursor. Show the alternative ("Tab: cabinet"). | low | S | fix |
| G10 | lures | **The fuse box is a readable note.** The prompt reads "READABLE NOTE · E Cut · R Restore" and it uses the note icon. A cut gives no feedback: no toast, no caption, no timer. The level's key lure is invisible as a lure. | `c1l2-ghost-01-fusebox.png`; `power_cut` at 188 and 320 with no HUD line | A real fuse.box asset and icon. Toast "Power cut: server wing". A dimming ring timer on the box and the affected rooms. A caption when the fixer starts out. | medium | S | fix |
| G11 | NPC | **Removing a guard has no cost.** Marrow was subdued at 1166 and hidden at 1843. Pike walked his loop for 70 s with no `guard_missing` and no radio check. I won with "Nobody gets hurt". The prototype had a partner-missing reaction at 15 s. | c1-l2 aggressive run, events 1166-2571 | Radio check-ins every 30-40 s. A missed check-in makes the partner walk to the last route point, search and stay wary for the mission. | medium | M | fix |
| G12 | tools | **The toolset is one coin.** It is pocketed for good. There is no throw preview. A pad throws a fixed 3 tiles ahead with no aim (`demo.ts` `throwCoin`). The Dead Hours briefing says "So do cans", but no can exists (interactable dump: 0 throwables). | harbour-4: `item_pocketed` 246. c1-l2 interactables list | 2-3 throwables per level (data exists in distractions.json). Hold F shows the arc, the landing ring and who will hear it (`planThrow()` exists). Pad: hold the throw button, aim with the right stick. | medium | M | fix |
| G13 | level | **Open Plan has no threat.** There are no guards. The cleaner noticed me (387), went "shaken" for 20 s and went back to work with no report. Running everywhere is optimal: 3 stars in 87 s (cap 90). | c1-l1 events 387-837; `c1l1-chips-01-end.png` | The cleaner reports to a lobby guard who searches, or the cleaner's call starts a 30 s "security on the way" timer. Then the cones mean something. | medium | M | fix |
| G14 | feedback | **Using the exit before the objective does nothing,** with no message. | c1-l1: "STAIRS E Use", press → no event, no toast | Toast "Not yet: take the data drive". | low | S | fix |
| G15 | rewind | **The rewind cost is hidden, and the debrief contradicts itself.** The card says "Rewind · Back 10 s". On normal it silently costs the ghost star. The debrief shows "Spotted 0" after 2 spotted-and-rewound runs, and the receipt still prints "Nobody saw you. I will remember it for both of us." | `h4-ghost-07-caught-card.png`, `h4-ghost-17-won.png` | The card says "costs the ghost star" on normal. Add a "Rewound spots: 2" stat. The receipt line follows the star state. | medium | S | fix |
| G16 | controls | **"Walk to cursor" is a straight-line steer.** It runs into walls and stops. | shapes-demo: Space toward the rotunda stuck at (21.94,0.35) for 12 s | Either call it "steer" and add a bump cue, or path around walls (owner: click-to-move was out of v1). | low | S | fix |
| G17 | readability | **The prompt is cut off at the screen edge** when the player is at the map's west wall. You can't read what E will do. | `c1l2-ghost-01-fusebox.png` ("DABLE NOTE / ut / estore"), `h4b-ghost-01-lights-off.png` | Clamp the prompt inside the viewport and flip it to the player's right. | medium | S | fix |
| G18 | controls | **Pad and real-browser keys are unverified, with two risks in code.** Pad0 is both primary and restart, and Pad9 is both pause and restart (`demo.ts` CONTROLS). A pad player mashing A on the won card replays at once. Alt as the sneak key can clash with browser Alt shortcuts (V is the alternate). | `demo.ts:381-390`; headless has no pad | Restart on the pad only through the focused card button. Test once with a real pad in Chrome and Firefox. | low | S | fix |
| G19 | onboarding | **The prologue never teaches the grab.** Kestle is immune (G3). The corridor guard's only takedown window is a 1.6 s turnaround behind a closed door: open it, step 1.2 tiles and start the hold, all in 1.6 s. | Arrived at 1124, left at 1164 before I reached him (harbour-4). 0 of 4 takedown attempts in the prologue. | One teachable takedown: Brannock's (16,9) pause becomes 6 s back-turned, reading the stair sign. A dossier line hints it. | high | S | fix |
| G20 | takedown | **No ambush from hiding.** The natural Mark of the Ninja move (wait in a cabinet or behind a door, strike as the guard passes) isn't a verb. I hid in cabinet-server for about 28 s, then had to get out and chase. | c1-l2: `hid` 467, `unhid` 1041, takedown at 1166 only because Marrow paused | A "strike from hiding" takedown when a guard passes within 1.25 tiles of the cabinet, facing ignored. It is loud: noise 1.5 tiles. | medium | M | owner |
| G21 | planning | **Tab is a text panel, not a map.** At the default zoom, c1-l2 (30x18) doesn't fit, so planning a route means memorising rooms. Invisible Inc and Mark of the Ninja let you see the whole board. | `c1l2-02-tab-overview.png` | Tab zooms the camera to fit the level, with pins, exits and last-seen ghosts. The sim keeps running (or pauses on easy). | medium | M | owner |

Note on reckless play: with real keys on the route a person takes (landing → electrical → corridor-2), Dead Hours reckless lost 7 of 7, all to Pike at corridor-2 within 10-14 s. Three of them came with no spot, and two with no notice. The levels file reports bots winning 82.5% by a direct sprint. Together these say the outcome hangs on one door-timing coin flip, not on skill.

## 4. Owner questions

Genre benchmark, concrete:

| game | what it does better | fits this game? |
|---|---|---|
| Mark of the Ninja | Every sound is a visible ring. Takedowns from hiding spots, doorways and above. You can always move faster than guards while silent. A spotted player has a short, readable beat. | Yes: ambush takedowns (G20), the reaction beat (G1, G5), faster silent movement (G2). |
| Thief | Forgiving blackjack from behind. Surfaces you choose by sound. Loot gives every route a purpose. | Partly: surfaces exist; a loot/optional layer exists as chips. |
| Invisible Inc | The full board is always readable. Peeking at doors costs time. A rising alarm level turns every mistake into lasting pressure. | Yes: escalation clock (Q4), board view (G21). Peek already exists. |
| Hitman | Disguises create social stealth. Scripted "opportunities" are found by reading and listening, and each one rewards observation with a unique kill or exit. | Opportunities yes, cheaply (Q5). Disguises later (Q6). |

1. **Close-range fairness (G1, G5).** An unaware or curious guard's touch is a spot with a 0.4 s beat, not a catch. Every spot starts with a 0.4 s reaction beat before the chase. Yes or no? *Recommend yes.* Today all 26 catches were sudden, and that is the main "unfair" feeling left.
2. **Faster silent movement (G2).** Sneak goes to 30 u/t (still silent, still slower than run), so you can close on a walking guard at 0.5 tiles/s. Yes or no? *Recommend yes.* Without it, the takedown is only a timing puzzle.
3. **Ambush from hiding (G20, Mark of the Ninja).** Strike from a cabinet or a door jamb when a guard passes within reach, whatever his facing. It is loud. Yes or no? *Recommend yes.* It turns hiding from waiting into a choice.
4. **Escalation clock (Invisible Inc).** Each spot, found body, missed check-in or fuse cut raises an alarm tier for the mission. Tier 1: guards wary. Tier 2: one extra guard enters. Tier 3: the marked exit locks and only the other exit is left (it ties into "Count the exits"). Yes or no? *Recommend yes, 3 tiers only.* It gives mistakes a cost short of failure and fixes "lures are free" (G4, G11).
5. **Hitman-style opportunities, lite.** One discoverable note per level reveals a timing or a trick, such as "Brannock reads the stair sign every 2 min" (a 6 s back-turned window) or "the ops printer jams if you look at it". Reading the note marks the opportunity on the map. Yes or no? *Recommend yes.* Notes, routines and devices already exist; it rewards observation, the genre's core pleasure.
6. **Disguises (Hitman).** A uniform lets you pass civilians and distant guards, and a close look blows it. Yes or no for the demo? *Recommend no for the demo, yes from chapter 2.* It doubles the detection rules, and the demo needs the basics tight first.
7. **Radio check-ins (G11).** Guards check in every 30-40 s, and a missed check-in sends the partner to search. Yes or no? *Recommend yes.* Without it, a quiet takedown is strictly better than avoiding a guard.
8. **Board view on Tab (G21).** Holding Tab zooms out to the whole level (it pauses on easy only). Yes or no? *Recommend yes.* Planning is half of stealth fun, and right now you plan from memory.

## 5. Top 5

1. **Close-range fairness:** no catch from unaware guards, a 0.4 s spot beat, and a steeper 2-4 tile fill (G1, G5, Q1). This turns 26 sudden losses into near misses and escapes.
2. **Make the takedown a real verb:**
   - sneak at 30 (Q2);
   - ambush from hiding (Q3);
   - one teachable back-turned guard in the prologue (G19);
   - Kestle off the wall (G3).
3. **Give lures a cost:** the fixer radios and a second guard guards the target, there are check-ins, and a small escalation clock (G4, G11, Q4, Q7). Dead Hours stops being a one-button solve.
4. **Interaction you can trust:**
   - pickup range 320;
   - doors within 0.75 tile always targetable;
   - tap or hold unlocks;
   - the cursor picks the target;
   - the prompt clamped to the screen (G6-G9, G17).
5. **A real toolset with feedback:**
   - 2-3 throwables per level with an arc preview and pad aim;
   - a real fuse box with a power-cut toast and timer;
   - an honest rewind cost on the card (G10, G12, G15).
