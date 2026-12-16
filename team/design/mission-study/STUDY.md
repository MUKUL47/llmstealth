# Mission study: what the best stealth levels do

Game designer and level designer, 2026-12-16. Research only. We borrow structures and ideas, never names, characters, levels or art. Companion files: `PATTERNS.md` (placement rules with numbers), `MISSIONS.md` (our original missions), `FUN.md` (top 10 changes). NPC behaviour is studied separately in `team/design/ai-spike/`; this file only touches AI where it shapes a level.

Source note: web sources are linked per section. Where a fact comes from common play knowledge rather than a fetched article it is marked *(play knowledge)*. Several making-of pages (PC Gamer, GamesRadar) were paywalled or truncated, so their headlines are cited only as evidence of reputation.

## 1. Which games and why

Picked for **mission and level structure** that maps onto a top-down, deterministic, data-driven office game with a visible-information (puzzle) style.

| # | Game | Why it is on the list | What we take |
|---|---|---|---|
| 1 | Hitman: World of Assassination (2016-2021) | The benchmark for sandbox missions; Sapienza is widely called the series' best level and one of the best levels of the 2010s ([Wikipedia](https://en.wikipedia.org/wiki/Sapienza_(Hitman)), [PC Gamer](https://www.pcgamer.com/the-making-of-sapienza-hitmans-best-level/)) | Public/private space taxonomy, concentric security rings, target routines, distractions (the coin), "one item, many uses", opportunities, replay via start points and challenges |
| 2 | Dishonored 1 and 2 | Lady Boyle's Last Party is called the series' greatest mission ([PC Gamer](https://pcgamer.com/the-making-of-dishonoreds-greatest-mission-lady-boyles-last-party)); Clockwork Mansion is the standout of D2 ([Kotaku](https://kotaku.com/a-closer-look-at-dishonored-2-s-clockwork-mansion-1789429571)) | Social level with a deduction puzzle, many entries, a level that rewires itself, behind-the-walls route, exits that become entrances |
| 3 | Thief II: The Metal Age | Often called the best stealth game ever ([NME](https://www.nme.com/features/why-thief-2-the-metal-age-remains-the-best-stealth-game-ever-made-3189680)); levels "shaped like real places" and designed before the story ([Ventcrawlers](https://ventcrawlers.blogspot.com/2020/03/the-almost-perfect-level-design-of.html)) | Loops instead of dead ends, readables as the map's voice, difficulty-scaled objectives, randomised key location, choose-your-targets heists |
| 4 | Mark of the Ninja | The readability benchmark: full information shown, like our see-everything mode; Nels Anderson's five rules ([Game Developer](https://gamedeveloper.com/design/-i-mark-of-the-ninja-i-s-five-stealth-design-rules)) | Visible noise rings, binary-feeling light, encounter-sized spaces, 3 seals + 3 scrolls per level, light smashing as a lure |
| 5 | Invisible, Inc. | Top-down, full-info, systemic; the clearest escalation design in the genre ([Game Developer deep dive](https://gamedeveloper.com/design/game-design-deep-dive-alarm-systems-in-klei-s-i-invisible-inc-i-)) | Security level that rises with time and actions, each step a known consequence; mission types as room recipes |
| 6 | Shadow Tactics: Blades of the Shogun | Top-down vision cones, real-time puzzle levels; the nearest genre neighbour to our view ([TV Tropes reception](https://tvtropes.org/pmwiki/pmwiki.php/YMMV/ShadowTacticsBladesOfTheShogun), [Gameranx mission 9](https://gameranx.com/features/id/114540/article/shadow-tactics-walkthrough-mission-9-kage-samas-camp)) | Guard groups that cover each other, lure + trap combos, bait items that move a whole group, "ten solutions but you see three" |

Also read, not picked: Monaco (top-down blueprint heists, multi-floor, coins to collect, several routes per objective; co-op focus makes single-player uneven ([GameSpot](https://gamespot.com/reviews/monaco-whats-yours-is-mine-review/1900-6407438/), [PopMatters](https://popmatters.com/171478-monaco-whats-yours-is-mine-2495757071.html))); Metal Gear Solid V and Splinter Cell Chaos Theory (great, but their missions lean on 3D verticality and gunplay we do not have). Randy Smith's GDC 2006 talk "Level Building for Stealth Gameplay" frames the goal: a level must feel securely guarded while giving real room to hide ([GDC Vault](https://gdcvault.com/play/1013211/Level-Building-for-Stealth)).

## 2. Hitman: World of Assassination

### Cross-cutting design ideas

- **Space taxonomy (IO Interactive, GDC 2019, Mette Podenphant Andersen).** Two families, six kinds ([Game Developer](https://gamedeveloper.com/design/mapping-out-the-subtle-social-cues-throughout-i-hitman-i-s-level-design)):
  - Public basic (town square): few rules, no enforcers, where you orient yourself.
  - Public purpose (alleys): no enforcers, layout nudges an action.
  - Public rule (a church): implied rules, soft enforcers; the safe place to teach trespassing.
  - Private basic (back alleys): trespass, mild danger, a breather between hot areas.
  - Private professional (kitchens): staff-only, the outfit rules are readable from the space.
  - Private personal: rare, where the target lives; "it should feel special".
- **Snail/spiral layouts.** Sapienza and Hokkaido "wrap around themselves", layers joined by slopes and stairs, no hard borders and no backtracking ([80.lv](https://80.lv/articles/the-snail-structure-of-hitmans-levels)).
- **Swiss cheese.** Volumes are densely interconnected so you never get lost and always have another way in ([Wikipedia](https://en.wikipedia.org/wiki/Sapienza_(Hitman))).
- **A level is a robot that keeps crawling after losing a leg**: it must keep working when the player breaks parts of it; "we don't create levels, we create locations" ([GamesRadar search summary](https://www.gamesradar.com/how-one-level-of-hitman-lasts-longer-than-most-games)).
- **Consistent item logic.** If one patio heater can be tampered with, all can; one item serves a lure, an accident, a long-range shot ([Superjump](https://superjumpmagazine.com/hitman-system-driven-design-and-patio-heaters)).
- **The coin.** Thrown near an NPC, they turn and walk to the spot, then return; the standard lure to pull a guard into a secluded spot for a takedown ([Kotaku](https://kotaku.com/hitman-s-deadliest-weapon-is-a-coin-1830384113), [Supercheats](https://www.supercheats.com/hitman-3/distract-the-enemy-with-coins), [speedrun.com lures guide](https://www.speedrun.com/hitman_2/guides/q27xs)).
- **Target routines are loops with hooks.** A target walks lobby, restaurant, courtyard; remove her cigarettes and she curses, leaves, then resumes ([Superjump](https://superjumpmagazine.com/hitman-system-driven-design-and-patio-heaters)). Playtests found one Sapienza target's loop too long, so it was shortened and kept in the mansion ([Wikipedia](https://en.wikipedia.org/wiki/Sapienza_(Hitman))).

### Mission A: Sapienza (World of Assassination, episode 2)

- **Goal:** two targets in a clifftop mansion, plus destroy a prototype in a lab under it.
- **Layout:** public town wraps around a private mansion; under it a lab reached by a few doors; outer rings: town square, church, harbour, beach, caves. Concentric danger around the mansion and its cliff ([Wikipedia](https://en.wikipedia.org/wiki/Sapienza_(Hitman)), [PC Gamer social science](https://www.pcgamer.com/how-the-creators-of-hitman-use-social-science-to-design-perfect-murder-playgrounds)).
- **Routes:** many; mansion has front gate (staff and guest outfits), garden wall, cliff and sea caves, observatory roof *(play knowledge)*. The lab has essentially one approach, the part critics disliked ([Wikipedia](https://en.wikipedia.org/wiki/Sapienza_(Hitman))).
- **Tools the level hands you:** outfits of staff roles, keys, poison, the golf ball, items near targets for accidents, telescope, a hidden gun cache in the town *(play knowledge)*.
- **Info sources:** overheard conversations that start "opportunities" (impersonate a doctor or a detective), notes, NPC chatter ([Wikipedia](https://en.wikipedia.org/wiki/Sapienza_(Hitman))).
- **NPC placement:** public town with civilians only; enforcers start at the mansion gate; guards dense in the garden and inside; the lab has its own staff ring.
- **Safe zones:** the whole town is a public safe ring to observe from.
- **Pacing:** calm wander in town, tension at the gate, peak inside, then exit choices (boat, car, plane, tunnel) *(play knowledge)*.
- **Optional / replay:** challenges, mastery unlocking new start points and stash items, escalation contracts *(play knowledge)*.
- **Why fun:** freedom without getting lost; the town is a free ring to plan from; every target loop passes several hooks.
- **Lesson for us:** a free ring around a guarded core; each objective needs more than one approach (the one-approach lab is the known weak spot).

### Mission B: The Showstopper (Paris)

- **Goal:** two targets at a fashion show and a secret auction upstairs.
- **Layout:** palace with the show on the ground floor (public guest area), a staff backstage, an upper floor with the auction (private), an attic and roofs. Grew from a catwalk into connected spaces: after-party bar, backroom staff areas, attic, auction ([GamesRadar search summary](https://www.gamesradar.com/how-you-make-hitman-level)).
- **Set piece opportunity:** a lighting rig over the stage that can be dropped as an accident ([GamesRadar](https://www.gamesradar.com/how-you-make-hitman-level)).
- **Tools:** staff outfits by role (waiter, model, security, technician); fuse and lighting panels; the targets' predictable schedules.
- **Replay:** thorough playthroughs measured at "at least 4 hours" in studio metrics ([GamesRadar](https://www.gamesradar.com/how-one-level-of-hitman-lasts-longer-than-most-games)).
- **Why fun:** an event with a schedule; every outfit opens one more layer, like keys made of people.
- **Lesson for us:** chapter 4 "Gala Night" is this shape: an event, a schedule, outfits as access tiers, a rig over the floor.

### Mission C: Situs Inversus (Hokkaido)

- **Goal:** a target in a private hospital, sealed at the start; no weapons in the building *(play knowledge)*.
- **Layout:** spiral like Sapienza: restaurant and spa ring, hospital wing, morgue, operating theatre, garden ([80.lv](https://80.lv/articles/the-snail-structure-of-hitmans-levels)).
- **Notable:** access is built on staff tiers (staff, doctor, security), and the operating theatre is a timed event.
- **Lesson for us:** a building where your toolkit is stripped forces the level's own items to do the work: good for one late "gear confiscated" mission.

## 3. Dishonored 1 and 2

### Mission D: Lady Boyle's Last Party (Dishonored, 2012)

- **Goal:** find which of three near-identical hosts is the target and remove her ([Kotaku](https://kotaku.com/dishonoreds-party-level-rewrote-the-rules-of-stealth-ga-1613011624)).
- **Layout:** walled mansion: grounds, ground-floor ballroom (public, masked guests), upstairs bedrooms (private), surrounding streets with rooftops.
- **Routes in:** rooftops and windows with a key to a side door into the gardens; a fence hop and an invitation to show at the front door; balconies, bedroom windows, back door. Walls too high to climb, so these are the options ([Kotaku](https://kotaku.com/dishonoreds-party-level-rewrote-the-rules-of-stealth-ga-1613011624)).
- **Social rules:** with an invitation, guards ignore you unless you act suspiciously; guests chatter and hint you upstairs.
- **Deduction:** the sisters differ only by costume colour; clues in the bedrooms and from guests reveal which one; the target is randomised per run ([TV Tropes summary](https://tvtropes.org/pmwiki/pmwiki.php/YMMV/Dishonored)).
- **Solutions:** quiet kill, lure her upstairs by conversation, or the non-lethal hand-off to an admirer (morally dark).
- **Side content:** a duel challenge from a guest; signing the guest book.
- **Why fun:** the safest room in the level is the busiest one; information is the key, not a keycard; the target changes on replay.
- **Lesson for us:** a social floor where being seen is fine and acting wrong is not; a "which one?" puzzle solved by reading the room.

### Mission E: The Clockwork Mansion (Dishonored 2, 2016)

- **Goal:** neutralise the inventor; free a prisoner ([Kotaku](https://kotaku.com/a-closer-look-at-dishonored-2-s-clockwork-mansion-1789429571)).
- **Layout:** a mansion that reconfigures with levers; behind the walls a service route of gears and crawlspaces; a two-layer lab arena; a prisoner's maze with pressure plates.
- **Vista first:** the house is framed on the approach so you see the objective and its scale.
- **Teaching:** an early lever wakes one dormant elite guard so you can study it safely; display cases block sight and chandeliers give hiding in the first encounter.
- **Tools:** rewireable light walls (become traps for guards), noise to lure guards into them; a chalkboard showing power use hints the non-lethal power puzzle; notes hint each option.
- **Antagonist voice:** the target taunts you over the intercom throughout.
- **Exits:** kitchen route, guest-room lift, a pool table that opens a fourth access, a crawlspace parallel to the main path; exits become entrances and the level loops.
- **Escalation:** the final room wakes all dormant guards; leaving the prisoner brings guards from a lift.
- **Why fun:** the building is a machine you learn and then use; there is always a "behind" to every room.
- **Lesson for us:** circuits that change doors and lights are our levers; a service crawl behind rooms is our behind-the-walls; an operator on the PA gives the level a voice.

Arkane's own principles ([Bethesda](https://bethesda.net/en-US/news/designing-an-arkane-game-level)): every alley has intent; guards walk believable routes from where they live or drink to their posts; explore and you find a payoff; obstacles with several outcomes; never impose pace, path or morality; architecture plausible and readable enough to plan.

## 4. Thief II: The Metal Age

General Thief lessons ([Radiator blog](https://www.blog.radiator.debacle.us/2011/01/dark-past-part-2-on-level-design.html)): "A level is a system"; rooms connect in many loops so one noise can lock down a wing; the fun is the line you take through the space, like a skater reading a course; give recovery tools (flash bomb) so a mistake can chain into a save.

### Mission F: Shipping... and Receiving

- **Goal:** rob warehouses in a dock district; choose which ([Ventcrawlers](https://ventcrawlers.blogspot.com/2020/03/the-almost-perfect-level-design-of.html)).
- **Structure:** several warehouses, each with several entries, plus a central control room that opens the lockboxes; readables and a purchasable hint point to the best loot.
- **Why fun:** early freedom; choosing targets is the plan.
- **Lesson for us:** a central "security room" switch that opens N lockers is a hub objective; a loot quota (any 3 of 5) makes route choice the puzzle.

### Mission G: Life of the Party

- **Goal:** cross the city by rooftops to a guarded tower and get inside during a party ([NME](https://www.nme.com/features/why-thief-2-the-metal-age-remains-the-best-stealth-game-ever-made-3189680), [Bit-Tech](https://bit-tech.net/features/gaming/pc/20-years-on-thief-ii/1/)).
- **Structure:** semi-open; about two dozen buildings crossed before the tower ([Radiator](https://www.blog.radiator.debacle.us/2011/01/dark-past-part-2-on-level-design.html)), with optional break-ins (a bank, manor houses) on the way, then a vertical tower of floors.
- **Pacing:** a long low-pressure traverse with optional side rooms, then a dense finale.
- **Lesson for us:** an approach act with optional break-ins along it; the side rooms are where optional objectives live.

### Mission H: Eavesdropping and Framed (two short lessons)

- **Eavesdropping:** the key's location is randomised across 14 spots, found by listening at doors ([Ventcrawlers](https://ventcrawlers.blogspot.com/2020/03/the-almost-perfect-level-design-of.html)). Lesson: overheard information + a seeded location = replay without new geometry.
- **Framed:** a watch station solved hall by hall; on Normal, knocking out more than a few guards fails the mission, pushing ghost play ([Ventcrawlers](https://ventcrawlers.blogspot.com/2020/03/the-almost-perfect-level-design-of.html)). Lesson: difficulty changes objectives, not only numbers.
- **Difficulty-scaled objectives** throughout Thief II (e.g. "hit 5 of 8 broadcast points" on normal in the finale). The finale's first half was criticised for inventory busywork across a huge map ([Ventcrawlers](https://ventcrawlers.blogspot.com/2020/03/the-almost-perfect-level-design-of.html)). Lesson: never make the player carry a crafting list across a big map.

## 5. Mark of the Ninja

Nels Anderson's five rules ([Game Developer](https://gamedeveloper.com/design/-i-mark-of-the-ninja-i-s-five-stealth-design-rules)):

1. **Transparent stealth:** lit or hidden reads at once (no meter guessing).
2. **Transparent AI:** three awareness levels with clear cues; a ghost marks the last seen point; guards go to a sound's source.
3. **Narrow gulf of execution:** do not make the inputs fight the plan.
4. **Limited cost of failure:** a checkpoint between almost every meaningful encounter, instant reloads.
5. **Less open worlds:** an encounter fits the screen plus 0.5-0.75 screen each way.

Level parts ([Game Developer 2D](https://www.gamedeveloper.com/design/reinventing-stealth-in-2d-with-i-mark-of-the-ninja-i-), [PC Gamer review](https://www.pcgamer.com/review/mark-of-the-ninja-review/), [GameSpot review](https://gamespot.com/reviews/mark-of-the-ninja-review/1900-6394787/), [TrueAchievements](https://www.trueachievements.com/a261352/perfection-achievement)):

- Every sound draws its hearing radius as a ring; aiming a noisemaker previews who will hear it.
- Breaking a light is a tool and a lure: the guard who comes to look walks into the dark, or into a trap.
- Hiding spots (doorways, plants, vents) are spaced through the level so an alarm can be survived.
- **Per level: 3 seals (level-specific challenges: "never break a light", "kill the target without alarm"), 3 hidden scrolls (lore), 3 score tiers: 9 honour points.**
- **Typical level (any mid-game estate, play knowledge):** an outdoor approach with patrols, a building in 3 to 4 encounter rooms, a target or item, an escape; each encounter has a high route, a low route and a through route.
- **Why fun:** you always know why a guard reacted, so every fail teaches.
- **Lesson for us:** our see-everything mode is this game's promise. Show noise rings before you throw. Keep encounters screen-sized: at 64 px a tile on a 1920x1080 screen that is about 30x17 tiles, so one encounter zone is about 20x14 tiles or smaller.

## 6. Invisible, Inc.

- **Security level 0-6, each made of 5 hidden sub-steps;** it rises at the end of each turn, on a kill and when bodies are seen. Effects stack: more cameras, firewalls +1 at level 2, an extra patrol enters at level 3 ([Game Developer](https://gamedeveloper.com/design/game-design-deep-dive-alarm-systems-in-klei-s-i-invisible-inc-i-), [PC Gamer review](https://www.pcgamer.com/invisible-inc-review)).
- **History:** first 20-30 levels, one per turn; too hard to read and random effects clashed with planning; cut to 6 with tooltips saying what comes next. Renamed "ALARM" to "SECURITY LEVEL" to fight the expectation that being seen is failure ([Game Developer](https://gamedeveloper.com/design/game-design-deep-dive-alarm-systems-in-klei-s-i-invisible-inc-i-)).
- **Effect on difficulty:** because the clock supplies pressure, each room can be easier; difficulty comes from mid- and long-term choices.
- **Levels:** procedural clusters of rectangular rooms with patrols, cameras, drones, laser grids ([PC Gamer review](https://www.pcgamer.com/invisible-inc-review)); criticism: levels look alike.
- **Mission types (play knowledge):** vault (loot behind a vault door), detention centre (rescue a prisoner who then must be escorted), server farm (pick programs), security dispatch (equipment), executive office (escort an executive to interrogate). Plus side loot: safes, consoles to hack for power.
- **Why fun:** every action costs time, so greed is a real choice; the exit is always marked, so "leave now" is always a valid plan.
- **Lesson for us:** an escalation clock that rises with time and noise, in a few readable steps, each with a known consequence shown ahead; side safes that tempt you to stay one more step.

## 7. Shadow Tactics: Blades of the Shogun

- **Look:** top-down, vision cones that show a near solid zone and a far dashed zone where crouched characters are not seen *(play knowledge)*, close to our light and stance rules.
- **Imai Town (mission 3):** a dense town, reputed as one of the hardest; guard groups watch each other, so killing one is seen by the next ([TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/YMMV/ShadowTacticsBladesOfTheShogun), [Gameranx mission 3](https://gameranx.com/features/id/114056/article/shadow-tactics-walkthrough-mission-3-imai-town/)).
- **Kage-sama's Camp (mission 9):** "by far the most open-ended, complex level"; a whistle-and-trap combo clears a bamboo grove; a bait bottle placed where one patrolling guard sees it pulls a trio of guards away ("if one sees it, they'll all go") ([Gameranx mission 9](https://gameranx.com/features/id/114540/article/shadow-tactics-walkthrough-mission-9-kage-samas-camp)).
- **Mount Tsuru (mission 4):** introduces disguise to enter a temple prison ([Gameranx mission 4](https://gameranx.com/features/id/114059/article/shadow-tactics-walkthrough-mission-4-mount-tsuru)).
- **Structure (play knowledge):** each mission is a map of "knots" (guard clusters) linked by quieter paths; you untie knots one at a time; a few heavy guards (samurai) ignore lures, so they must be routed around. Optional badges per mission (speed, no kills, no alarms, specific tricks) drive replay.
- **Reception:** "there are ten ways to solve it but you can only think of three" ([GameGeeker](https://gamegeeker.com/games/shadow-tactics-blades-of-the-shogun/review?market=US)); missions run up to an hour+.
- **Lesson for us:** design guard **knots** where guards cover each other; give lures that move a group; include a guard type that ignores cheap lures (our captain).

## 8. Common pattern table

| Pattern | Hitman | Dishonored | Thief II | Mark of the Ninja | Invisible Inc | Shadow Tactics |
|---|---|---|---|---|---|---|
| Free/safe ring around a guarded core | town around mansion | party ballroom | rooftops | outdoor approach | none (pressure instead) | quiet paths between knots |
| 3+ routes to the objective | yes, often 5+ | 5+ entries | several per building | high/low/through per room | doors + hacking | yes |
| Access by people (outfits) | core | invitation, mask | no | no | no | disguise mission |
| Info found in level | overheard opportunities | clues, notes, chalkboard | readables, listening at doors | scrolls (lore) | intel consoles | none much |
| Distractions | coin, radios, items | noise, rewired traps | noisemaker arrows, water on torches | noisemaker, smash lights | none (doors) | whistle, bait bottle |
| Lure into trap/dark | coin to secluded spot | noise into light walls | water arrow torches | broken bulb over mine | n/a | whistle + trap |
| Escalation | guards, lockdown of area | elite wake-up, lift guards | wing lockdown | alarm + searchers | 6-step security level | alarm brings reinforcements |
| Replay hooks | start points, challenges, mastery | random target, routes | random key, difficulty goals | seals, scrolls | procedural | badges |
| Level voice | NPC chatter | target on intercom | readables | scroll haiku | agency voice | character banter |

## 9. Five takeaways for Ghost Ledger

1. **Ring around a core, not a corridor of rooms.** A calm, observable outer ring, a guarded inner ring, a special objective room (Hitman, Dishonored, Thief).
2. **Information is a key.** Codes, the right drawer, the right executive: found by reading notes, overhearing, terminals (Dishonored, Thief Eavesdropping, Hitman opportunities).
3. **Distractions are the main verb.** Coin, broken light, bait item: pull a guard off a line into dark or into a takedown nook (all six games).
4. **Escalation is a readable clock, not a fail.** Few steps, each with a shown consequence (Invisible Inc, Thief, Dishonored).
5. **Replay from the same geometry.** Random info location per seed, start points, feats per mission (Thief, Dishonored, Hitman, Mark of the Ninja).
