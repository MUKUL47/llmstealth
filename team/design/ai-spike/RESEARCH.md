# NPC behaviour in stealth games: research spike

Game designer, 2026-12-16. Scope: how stealth NPCs move, patrol, hear, look, search, react and coordinate, before any LLM. Every claim carries its source. "Read" means the primary text was read for this spike; "summary" means only a secondary write-up or search summary was available; "memory" means common knowledge not re-verified here, flagged so nobody builds on it blindly.

Sources marked GAIP are the free Game AI Pro chapters at gameaipro.com.

---

## 1. The four things every source agrees on

1. **Fair beats realistic.** "It's only important what's plausible from the player's point of view ... it's what the player thinks the NPC can see and hear." (Walsh, Splinter Cell Blacklist, GAIP2 ch28, read). Crytek: "once players realize that the AI are cheating, then they naturally tend to feel cheated" (GAIP ch31, read). Players are bad at spotting AI strategy and cheating, so small invisible help is fine; visible cheating is not (Lidén-style study, GAIP3 ch4, read).
2. **Consistent numbers, varied presentation.** "We need ... similar distances and timing for reactions every time, but the animations and barks need to be different" (Blacklist, read). Shadow Tactics gives every guard the same cone size, turn angles and speed, and keeps settings the same across difficulties (Wagner, read via summary).
3. **The NPC must say what it is doing.** Thief's 18-month crisis was players not knowing why they were seen; the light gem fixed it (Game Developer on Thief, summary). Blacklist, FEAR, TLOU all say barks/dialogue are what make the decision visible (all read).
4. **A guard with nothing smart to do must still look busy and plausible.** "There is nothing worse than ... outflanking an NPC just to realize that he's just sitting there staring at a wall" (Blacklist, read). Aragami's guards are the counter-example reviewers hate: last guard alone not suspicious, a few seconds of looking around after a body, then back to patrol (Aragami 2 reviews, summary).

---

## 2. Per game

### Thief: The Dark Project (Looking Glass, 1998)
- **What:** Awareness is a set of discrete states (how sure the AI is of presence, location, identity). Each object has intrinsic visibility 0..1 from light, movement, exposure; player light is weighted toward the floor under the player so the player can predict it. Ordered vision cones each with their own acuity; one rear motion-sensitive cone gives a "spidey-sense" of being followed. Sounds carry semantic tags and travel through level geometry. **Increases pass a time filter whose delay depends on the current state: that is the reaction time and the player's forgiveness. Decreases go through a "capacitor": awareness steps down through every intermediate state.** After pulses stop, the AI keeps "free knowledge" scaled by its state, which looks like deduction without visible cheating. Knowledge spreads to peers by speech and observation, with limits on how far it cascades. (Leonard, read via summary of the 2003 article.)
- **Why:** keep the player in the "grey zone" between seen and unseen; "peek-a-boo": the AI should not see you before you could see it.
- **Liked:** the light gem, the grey zone, "must have been rats" de-escalation (memory). **Hated:** early builds where hidden players were seen instantly.
- Sources: [Leonard, Building an AI Sensory System (Thief)](https://www.gamedeveloper.com/programming/building-an-ai-sensory-system-examining-the-design-of-i-thief-the-dark-project-i-); [Building the original Thief's stealth system](https://www.gamedeveloper.com/design/building-the-original-i-thief-s-i-revolutionary-stealth-system).

### Splinter Cell Conviction / Blacklist (Ubisoft Toronto)
- **Vision:** raycasts to 8 bones; stance sets how many must be visible to start the timer. Timer range set by the detection shape the player is in, scaled linearly by distance; light and NPC state scale it too. Cones replaced by boxes (Conviction) then a "coffin" shape that widens then narrows, so far-off lateral targets are not seen. Admits a hard edge: 1 cm outside = never, 1 cm inside = seen in "a couple of seconds at most".
- **Environment (TEAS):** level split into areas (sub-navmeshes) joined by choke nodes (doors, windows), each with position nodes used as fallback watch positions, plus area metadata: size, **how many NPCs should enter for search or combat**, area type. NPCs who cannot see the player cover the chokes into his room instead of staring at walls; dead-end rooms get the exit covered.
- **Changed objects (best bang for buck):** an object that changes state creates an event with a lifetime; the **first NPC to witness it claims it** and does a minor investigation, sold with a stop, a look and a line ("Did I leave that door open?"), then a sweep animation through the door. Reviewers specifically praised guards noticing opened doors and lights. Recency matters: lights off 5 s ago are suspicious, 5 min ago are not.
- **Hearing:** each audio event has a radius and a **priority**. Sound distance = path through the area graph: source to the nearest choke into the next area, choke to choke, last choke to listener (Euclidean only inside one room). Fairness fix: **NPCs off screen and far enough away hear certain events at half range**, also applied to indirect visual events. "The game instantly became more fun."
- **Barks:** three tiers: specific ("I think I heard footsteps"), then generic, then fully generic ("Huh?"), cycled so players get the teaching line the first few times and never the same memorable line twice.
- **Social:** conversations are group behaviours that get first claim on events: first minor noise ("must've been the TV"), second one ("that wasn't the TV, go check"), one investigates, one waits, partner killed → "Are you ok over there?" and a systemic investigation. **Disappearing-NPC trick: if A was in earshot of B for 10 s and then hears nothing from B for 5 s, A gets an investigate event (long cooldown).** Alert states persist; guards don't fall back to idle after a body.
- **Contextual:** same event, different meaning: body in a quiet base = alarm; body in a war zone = ignore. Player on an unreachable roof = "flush him out", then "fall back".
- Sources: [Walsh, GAIP2 ch28](http://www.gameaipro.com/GameAIPro2/GameAIPro2_Chapter28_Modeling_Perception_and_Awareness_in_Tom_Clancy's_Splinter_Cell_Blacklist.pdf); [Bringing balance to stealth AI in Blacklist](https://gamedeveloper.com/design/bringing-balance-to-stealth-ai-in-splinter-cell-blacklist); [GDC 2014 talk](https://gdcvault.com/play/1021236/Modeling-AI-Perception-and-Awareness).

### Mark of the Ninja (Klei, 2D)
- **Interest sources** live in the world, **interests** live in a brain. About 60 designer-defined source types, data only (`sense`, `priority`, `radius`, `ttl`, `rediscoverable`, `noduplicateradius`, `followowner`, `condition`). Two senses only: sight and sound; "smell" for dogs is a short sight source with a condition.
- **Sound is heard only if there is a walkable path** (A* on a sound mesh) within the radius; the same path drives audio filtering. Sound radii are drawn on screen as rings: the readability backbone of the game.
- **Detection is driven from the source, not the agent**: the source collects everyone who can sense it and assigns roles: one **sentry/group leader** who barks "go check it" and hangs back, one or more **investigators**, the rest **bystanders** who glance and lower the interest's priority. "Allowing them to separate closely clustered guards ... instead of running into a brightly lit room and getting shot by five guys."
- **Priority:** integer; higher replaces lower; **equal priority: newest wins** (corpse, noises, suspect all 4; broken light 1; missing 2; distraction flare 10; terror 20). One interest per agent, no queue; after investigating, the situation resets naturally.
- **Each source is noticed once per agent** (source keeps a discoverer list); investigated sources are removed. Only the "suspect" source on the player is rediscoverable, and it reaches further than full sight, so it pulls guards in to look before they can see you.
- Repeated same-type nearby interests (running footsteps) update the current interest instead of creating new ones.
- Interests double as light scripting: give a guard an interest and he paths there, opens doors, searches; if the player changes the situation nothing breaks.
- Sources: [Miles, GAIP ch32](http://www.gameaipro.com/GameAIPro/GameAIPro_Chapter32_How_to_Catch_a_Ninja_NPC_Awareness_in_a_2D_Stealth_Platformer.pdf).

### The Last of Us (Naughty Dog)
- **Vision:** cone angle inversely proportional to distance (wide near, narrow far). Timer up while seen, down while not; perceived at ~1-2 s for a typical NPC, much lower in combat, higher before the NPC ever saw the player. Many-joint raycasts were unpredictable for players; they switched to **one point: chest in stealth, top of head in combat** (player-favouring in stealth).
- **No cheating on position:** a perceiving NPC writes an entity with location and time and broadcasts it; nobody updates it unless someone perceives again.
- **Combat cycle:** surround, advance; if nobody saw the player for 10 s, one NPC approaches; then search. This took ~2 min in tests, "far too long"; fix: **if the player moved more than 5 m from the believed spot, force an approacher at once** (cycle ~30 s). A deliberate cheat for pacing.
- **Search map:** grid cells; known position = one hot cell; once lost, cells bleed into neighbours over time; cells visible to any NPC (exposure map) are cleared each frame. NPCs search the remaining cells.
- **Exposure map:** 2D bitmap of what the player (or any NPC) can see; used as a path cost (sneak routes, flanks).
- **Architecture:** prioritised "skills" (FSM at top: panic, advance, investigate, hide, flank...), each with its own small state machine, pushing simple behaviours (MoveTo, TakeCover). **Post selectors**: candidate points rated by multiplied 0..1 criteria curves, 17 selectors at ship.
- **Combat Coordinator:** global role tickets: Flanker (only the ideal one), Approacher, Investigator, StayUpAndAimer, OpportunisticShooter. **Distraction sound → NPCs request the Investigator role; one gets it, walks to the ideal post, animates, returns to its script if nothing found.**
- Sources: [McIntosh, GAIP2 ch34](http://www.gameaipro.com/GameAIPro2/GameAIPro2_Chapter34_Human_Enemy_AI_in_The_Last_of_Us.pdf).

### Dishonored / Dishonored 2 (Arkane)
- Dishonored 1 chased using breadcrumbs the player drops: effectively omniscient, "can feel unfair and frustrating ... when it is noticed". Dishonored 2 first used dead reckoning (extrapolate last position and direction); NPCs hit walls and gave up too early. Shipped: **an influence-map flood**. Seed heat H at the last known cell, a barrier on the half-plane behind the player's direction; each step heat spreads to untouched neighbours, old cells cool by 1, the barrier spreads so heat cannot flow backwards. Stop when nothing to heat, more than MH cells heat in one step (wide open area), or MS steps. **Chase target = heat-weighted centroid** (snap to nearest warm cell). Values: H = 20, MH = 25, MS = 20/30/40 by difficulty. In wide spaces it stops early (switch to slow search), in corridors it runs long. Re-run on a high-priority stimulus; sight goes back to engage. On arrival: explicit give-up (look around, bark disappointment) then slow search. Players learned to lay traps on the predicted path.
- A "mastermind" layer steers groups (PC Gamer headline, body not readable); guards within earshot of "Hey, you over there!" join the hunt (GMTK transcript, summary).
- Sources: [Couvidou, GAIP Online 2021 ch6](http://www.gameaipro.com/GameAIProOnlineEdition2021/GameAIProOnlineEdition2021_Chapter06_Flooding_the_Influence_Map_for_Chase_in_Dishonored_2.pdf); [GDC 2017 Taking Back What's Ours](https://gdcvault.com/play/1024159/contactUs); [PC Gamer, mastermind AI](https://www.pcgamer.com/dishonored-2s-guards-are-driven-by-a-left-4-dead-like-mastermind-ai).

### Hitman (2016 onward, IO Interactive)
- Behaviour trees driven by goals; knowledge from **sensors** (local, breakable by line of sight or distraction) and **services** (shared, periodically updated: Disguise, Dead Body, Hitman/last-seen). Characters remember last known positions and notice missing or tampered items. **Situations** take over groups and hand out roles (guards hunt, staff flee and report). Escort-search: after a timer the nearest guard checks the VIP's last position; others fan out if needed. Over 300 BT characters per level, LOD by distance; crowds of 1000+ are cheap state machines with behaviour zones and panic flows (Dijkstra to exits).
- **Disguise:** most NPCs accept a matching outfit; **enforcers** (marked with a white dot) see through it, with a partial ring while their suspicion builds; restricted areas raise suspicion.
- **Coins:** a guard who already reacted to a thrown coin turns to the sound but will not walk over again (forum observation); guards pick the coin up and go back to their routine (Kotaku); passive distractions wait until a current investigation ends (speedrun guide). All player-observed, not developer-confirmed.
- **Hated:** the coin is so reliable it is "Hitman's deadliest weapon" (Kotaku): one-guard, always-works distractions trivialise levels.
- Sources: [The AI of Hitman 2016 (Thompson)](https://gamedeveloper.com/design/the-ai-of-hitman-2016-); [Hitman Wiki: Disguise](https://hitman.fandom.com/wiki/Disguise); [Hitman forum: tossing coins](https://www.hitmanforum.com/t/question-about-tossing-coins/9400); [Kotaku: Hitman's deadliest weapon is a coin](https://kotaku.com/hitman-s-deadliest-weapon-is-a-coin-1830384113); [Speedrun.com lures guide](https://www.speedrun.com/hitman_2/guides/q27xs); [Vehkala, Hitman Absolution AI, GDC Europe 2013](https://gdcvault.com/play/1019353/Creating-the-AI-for-the).

### Metal Gear Solid (1998) and V (2015)
- MGS phase ladder: **Alert** (seen) → **Evasion** (search last known position) → **Caution** (patrols with reinforcements) → **Normal**, each step driven by radio reports (Khatib, read via summary). MGSV Ground Zeroes guides: during alert guards converge on the last known position and work outwards (summary).
- MGSV **revenge / enemy preparedness**: repeated headshots → helmets; repeated night infiltration → lights and night vision. The world adapts to your habits between missions.
- Sources: [Khatib, Examining the essential building blocks of stealth play](https://gamedeveloper.com/design/examining-the-essential-building-blocks-of-stealth-play); [Metal Gear Wiki: Revenge System](https://metalgear.fandom.com/wiki/Revenge_System_(enemy_preparedness)); [Ground Zeroes enemy statuses guide](https://www.gamerguides.com/metal-gear-solid-v-ground-zeroes/guide/the-basics/being-sneaky/enemy-statuses).

### Invisible Inc (Klei, turn-based, deterministic in-level)
- **Alarm 0..6**, rises on kills, on bodies seen, and **every turn**. Each level has 5 invisible sub-steps; only full steps change anything (level 2: firewalls +1; level 3: an extra patrol enters). Started with 20-30 random-effect levels; players could not tell when it mattered, so they cut to 6 readable steps with tooltips warning of the next threat. Randomness inside a level was removed: "no dice rolls" (reviews).
- "The floorplan itself is the AI": guards are simple and predictable, pressure comes from the alarm and level layout (Lesson article). Players still called the alarm unfair; fiction, UI and the rename to "Security Level" helped.
- Sources: [Lantz, Alarm systems in Invisible Inc](https://gamedeveloper.com/design/game-design-deep-dive-alarm-systems-in-klei-s-i-invisible-inc-i-); [The problems of modern stealth design, and how Invisible Inc solves them](https://www.gamedeveloper.com/design/lesson-the-problems-of-modern-stealth-design-and-how-invisible-inc-solves-them); [PC Gamer review](https://www.pcgamer.com/invisible-inc-review).

### Shadow Tactics / Desperados III (Mimimi)
- Cones with zones: bright (off limits), dark/striped (crouch only), dotted (bush: invisible while crawling unless the enemy walks in). Detection: unique sound, cone focuses and turns, slow motion, yellow fills from the eyes toward you; reach you = detected. **All guards share cone size, turn angles and speed.** Static cones only in special cases (two guards talking). "Reckless" guards sometimes walk through blind areas. Only one cone shown at a time. Wagner: the viewcone is the most important factor in encounter design; patrols change which spaces are dangerous over time. "Guards are usually impossible to kill without a distraction."
- Desperados III distractions by range and sense: short visual (Doc's bag), medium auditory (coin), long auditory (whistle); some enemy types do not fall for distractions; spotted guards' shouts pull others in.
- Sources: [Wagner, Dynamic detection in Shadow Tactics](https://gamedeveloper.com/design/game-design-deep-dive-dynamic-detection-in-i-shadow-tactics-i-); [Gamepressure: Desperados III exploration and sneaking](https://www.gamepressure.com/desperados-iii/exploration-and-sneaking/zdd045).

### Alien: Isolation (Creative Assembly)
- **Two tiers.** The director always knows where player and alien are, but only sends the alien to the player's **general area**, never the exact spot; the alien's behaviour tree (100+ nodes, ~30 top-level) must find you with its own senses. **Menace gauge** rises with proximity, with the player seeing or hearing the alien, and with tracker distance that is quickly reachable; at the threshold the director sends it backstage (vents) for a cooldown. Tunables: cooldowns, time to peak, menaces per front-stage sequence.
- **Behaviour unlocks:** lockers search, vent crawl etc. unlock after the player has escaped several times, never from player deaths (would feel unfair); some are tied to campaign points. Searches: "stalking" with a radius that shrinks each pass; points of interest visited in a suboptimal, visibility-weighted order (looks like doubt); designers mark areas it never looks at. It teleports only twice in the campaign, both for cutscenes. Weapons fire triggers it much faster than movement noise; Novice cuts vision and movement-sound sensitivity by over a third.
- Sources: [The Perfect Organism (Thompson)](https://www.gamedeveloper.com/design/the-perfect-organism-the-ai-of-alien-isolation); [Revisiting the AI of Alien: Isolation](https://www.gamedeveloper.com/design/revisiting-the-ai-of-alien-isolation).

### Third Eye Crime (Moonshot, Isla)
- A whole stealth game built on **occupancy maps**: once line of sight breaks, probability spreads to nearby cells; guards search the likely cells; the player sees the guards' belief and the puzzle is to misdirect it. AI technique as the core mechanic.
- Sources: [Isla, Third Eye Crime: Building a Stealth Game Around Occupancy Maps, AIIDE 2013](https://ojs.aaai.org/index.php/AIIDE/article/view/12663); [Isla & Baekkelund, From the Behavior Up, GDC 2013](https://gdcvault.com/play/1018057/From-the-Behavior-Up-When); [Steam page](https://store.steampowered.com/app/301420). Original technique: Isla, "Probabilistic Target Tracking and Search Using Occupancy Maps", AI Game Programming Wisdom 3, 2006 (cited by GAIP2 ch27).

### Monaco, Aragami (short)
- **Monaco:** a civilian who sees you runs to the nearest guard; that guard goes to the red "!" at your last known position. Any guard or civilian left alive can revive downed guards (fan guide, summary). Simple, readable, social. [TrueAchievements Monaco hints](https://www.trueachievements.com/game/Monaco/walkthrough/2)
- **Aragami:** the anti-reference. Guards can be lured one at a time until difficulty collapses; the last guard alone is not suspicious; a body gets a few seconds of looking, then patrol. [PC Gamer on Aragami](https://pcgamer.com/how-aragamis-teleporting-ninja-assassionations-gets-stealth-wrong); [Twinfinite Aragami 2 review](https://twinfinite.net/ps4/aragami-2-review-assassinating-expectations/).

---

## 3. By topic

### 3.1 Architecture: FSM vs behaviour tree vs HTN vs GOAP vs utility
| Option | Who shipped it | Strength | Weakness for us |
|---|---|---|---|
| FSM, prioritised states, small sub-FSMs | TLOU "skills" (read); MGS alert phases; FEAR's runtime FSM has only 3 states (Goto, Animate, UseSmartObject) | Readable, maps 1:1 to "?" / "!" stages, cheap to hash and save | Transitions grow quadratically if every behaviour is a state |
| Behaviour tree / DAG | Halo 2 (~50 behaviours, depth ~4), Alien Isolation (100+ nodes), Hitman | Reuse, designer-editable | Running-node state is awkward to serialise into a hashed component; overkill for 7 states |
| GOAP | F.E.A.R. (A* over actions) | Emergent sequences | Hard to predict and tune; stealth wants predictability |
| HTN | Killzone 2 bots, Horizon (Decima) | Plans with designer structure | Heavy; the LLM director is our planner layer |
| Utility scoring | Dave Mark & Kevin Dill (GDC 2010), Dragon Age Inquisition, Alien director job system | Smooth choices among options (who goes, which spot) | As the top-level selector it becomes opaque; use inside a state |
| Influence/occupancy maps | TLOU search map, Dishonored 2 chase flood, Third Eye Crime | Spatial belief without cheating | Needs a grid and a cost budget |

Dual-utility (rank first, then weighted pick within a margin) avoids both the rigid predictability of absolute utility and the odd picks of weighted random (Dill, GAIP2 ch3, read). The general consensus: emulate rather than simulate; limited readable patterns beat clever opaque ones (Khatib).
Sources: [Orkin, Three States and a Plan (F.E.A.R.)](https://pages.cs.wisc.edu/~dyer/cs540/handouts/gdc2006_orkin_jeff_fear.pdf); [Isla, Handling Complexity in the Halo 2 AI](https://gamedeveloper.com/programming/gdc-2005-proceeding-handling-complexity-in-the-i-halo-2-i-ai); [Guerrilla: HTN Planning in Decima](https://www.guerrilla-games.com/read/htn-planning-in-decima); [Humphreys, Exploring HTN Planners through Example, GAIP ch12](http://www.gameaipro.com/GameAIPro/GameAIPro_Chapter12_Exploring_HTN_Planners_through_Example.pdf); [Behavior Tree Starter Kit, GAIP ch6](http://www.gameaipro.com/GameAIPro/GameAIPro_Chapter06_The_Behavior_Tree_Starter_Kit.pdf); [Mark & Dill, Improving AI Decision Modeling Through Utility Theory, GDC 2010](https://gdcvault.com/play/1012841/Improving-AI-Decision-Modeling-Through); [Dill, Dual-Utility Reasoning, GAIP2 ch3](http://www.gameaipro.com/GameAIPro2/GameAIPro2_Chapter03_Dual-Utility_Reasoning.pdf).

### 3.2 Perception, reaction time and lag
- Thief: rise delayed by a state-dependent filter, fall stepped through every level (read). TLOU: 1-2 s timer, faster in combat (read). Blacklist: timer range by shape, scaled by distance (read). Crytek TTPS: primary and secondary (peripheral) FOV produce different stimuli; primary overrides (GAIP ch31, read). Our DETECTION.md meter already covers this; the gap is behaviour timing around it.
- Search intuition cheat: let the NPC "know" the target position for **2-3 s after losing sight** (Halo, Crysis, Crackdown; Welsh GAIP2 ch27, read).

### 3.3 Investigation of last known position, search spreading, give-up
- **Two search kinds** (Welsh, read): *cautious* (unknown source: bottle, prop): walk, glance, **only phase 1**: go until you have line of sight on the point (or as close as possible), look, done; **limit to one investigator** so the player can peel guards off. *Aggressive* (known hostile: gunfire, lost target, radio report): run until line of sight on the estimated point, then walk; phase 1 with 2-3 NPCs max; phase 2 broad search.
- **Phase 2:** a search coordinator holds a pool of **search spots** (cover / tiles hidden from the estimated position). Each searcher asks for the best free spot (scored mostly by distance to estimated position and to the searcher, plus a *subtle* weight toward the player's real position for "intuition"), marks it in progress, walks with glances; every 1-2 s it ray-checks all unsearched spots in its view and marks them searched. Ends when the pool is empty or a time limit passes; **NPCs filter back to routine one by one, never all at once** (hive-mind look). Refill by un-marking oldest spots or widening the radius.
- **Gap detection:** while walking, side rays slightly ahead detect openings; the NPC randomly picks walk over, turn, or head-only glance.
- TLOU: bleeding grid cleared by vision. Dishonored 2: directional flood for the chase leg, then slow search. Alien: shrinking radius passes, suboptimal visit order.
- MGS: Alert → Evasion → Caution → Normal. Blacklist: alert states persist. Aragami's "few seconds then patrol" is the thing to avoid.
- Sources: [Welsh, Looking for Trouble, GAIP2 ch27](http://www.gameaipro.com/GameAIPro2/GameAIPro2_Chapter27_Looking_for_Trouble_Making_NPCs_Search_Realistically.pdf); TLOU, Dishonored 2, Alien above.

### 3.4 Tactical position selection, squads, radio
- Killzone positions are scored candidate points (Straatman & Beij); CryEngine's Tactical Point System has a query language (Jack, GAIP ch26); TLOU post selectors multiply 0..1 curves.
- Roles: TLOU Combat Coordinator tickets; MotN sentry/investigator/bystander assigned at the stimulus; Hitman situations; Days Gone squads assign roles as sub-behaviours slotted into each AI's normal hierarchy, so higher-priority individual behaviours still win (GAIP Online 2021 ch12, read).
- Blacklist TEAS area metadata says how many NPCs should enter an area for a search.
- Sources: [Straatman & Beij, Killzone's AI: Dynamic Procedural Tactics](http://www.cgf-ai.com/docs/straatman_remco_killzone_ai.pdf); [Jack, Tactical Position Selection, GAIP ch26](http://www.gameaipro.com/GameAIPro/GameAIPro_Chapter26_Tactical_Position_Selection.pdf); [Squad Coordination in Days Gone](http://www.gameaipro.com/GameAIProOnlineEdition2021/GameAIProOnlineEdition2021_Chapter12_Squad_Coordination_in_Days_Gone.pdf).

### 3.5 Patrol design: loops, ping-pong, stops, randomness vs predictability
- Stealth wants predictable patrols the player can read and time (Shadow Tactics: shared speeds and angles; Invisible Inc: deterministic guards; Blacklist: "predictability does not mean repetitiveness").
- Pure fixed patrols get solved: our own playtest showed the ghost route won 100% with fixed patrols and dropped to 80% once pauses varied ±30% by seed (DESIGN.md, Playtest v2).
- Research on dynamic patrol: Al Enezi & Verbrugge use a **staleness** metric that sends guards to under-visited areas (AIIDE 2020); a potential-field approach (arXiv 2025) blends a decaying "confidence" (recently covered) field, an "information" (last seen) field and connectivity; it out-captured an FSM baseline (80% vs 12% on grids) but is an academic chaser, not tuned for readability.
- Sources: [Dynamic Guard Patrol in Stealth Games, AIIDE 2020](https://ojs.aaai.org/index.php/AIIDE/article/view/7425); [Generic Guard AI with Composite Potential Fields](https://arxiv.org/html/2508.18527v1).

### 3.6 Civilians and ambient life
- **Schedules:** a schedule maps time to an action; one NPC is stale, a dozen on different schedules is a living world (GAIP ch36, read).
- **Smart objects / smart zones:** objects and zones carry the behaviours and roles for whoever uses them (waiter, client, friend), with triggers and an orchestration (GAIP2 ch11, read; idea from The Sims).
- Hitman crowds: cheap FSMs plus behaviour zones and panic flows. Monaco and Hitman civilians report to guards rather than fight.
- Sources: [Breathing Life into Your Background Characters, GAIP ch36](http://www.gameaipro.com/GameAIPro/GameAIPro_Chapter36_Breathing_Life_into_Your_Background_Characters.pdf); [Smart Zones, GAIP2 ch11](http://www.gameaipro.com/GameAIPro2/GameAIPro2_Chapter11_Smart_Zones_to_Create_the_Ambience_of_Life.pdf).

### 3.7 Sound propagation
| Method | Game | Note |
|---|---|---|
| Radius, straight line | many | Hears through walls: unfair |
| Radius + walkable path must exist (A* on sound mesh) | Mark of the Ninja | Same path drives audio filtering |
| Path distance through area/portal graph (choke to choke) | Blacklist (TEAS) | "Rough approximation ... never looked back"; a sound 10 m away in another room can count as 50 m |
| Straight line with per-wall cost | our current `soundCost` | Cheap; ignores doors as openings, so a noise beside a wall is muffled even with an open door one tile over |
| Strength thresholds per sound kind | Alien Isolation | Gunfire triggers much faster than footsteps |
Thief propagated sounds through level geometry (read); its room-and-portal database is memory only.

### 3.8 Looking behaviour
- Head and gaze carry intent: Blacklist reaction animations (stop, look at the door, sweep left-right), Welsh gap glances with three variants (walk over, turn, head-only), Thief's rear motion cone, Alien's short ray behind it. Shadow Tactics: the cone itself is the look, turned and focused on suspicion. Flashlights: MGSV adds weapon lights as an adaptation to night play.

### 3.9 Barks and readability
- Blacklist three-tier barks (read). FEAR: "AI characters should talk to each other about what they are doing"; dialogue broadcasts intent and fakes squad coordination; "dialogue works better than barks for conveying agent intelligence or even intelligence that doesn't actually exist" (Orkin, GAIP2 ch2, read). Mark of the Ninja: sound rings, stage icons. Hitman: enforcer dot, suspicion ring. Invisible Inc: few readable steps beat many hidden ones.
- Source: [Orkin, Combat Dialogue in FEAR, GAIP2 ch2](http://www.gameaipro.com/GameAIPro2/GameAIPro2_Chapter02_Combat_Dialogue_in_FEAR_The_Illusion_of_Communication.pdf).

### 3.10 Fairness and AI cheating
- Allowed cheats that read as intuition: 2-3 s of known position after LOS loss (Welsh); a subtle pull toward the real position in search-spot scoring (Welsh); TLOU's 5 m rule; Alien's director "general area"; Blacklist halving off-screen hearing (cheating *for* the player). "Hustling" (cheating for the player's benefit) goes unnoticed (GAIP3 ch4, read).
- Forbidden: breadcrumb omniscience (Dishonored 1, abandoned); unlocks from player deaths (Alien); teleporting (Alien twice, cutscenes only); hearing through walls; whole-base alert from one guard (GMTK part 3 complaint, summary).

### 3.11 Difficulty tuning
- Shape and scale, not new behaviours: Blacklist cone shapes and hearing by difficulty; Dishonored 2 MS 20/30/40; Alien Novice cuts senses by a third; Shadow Tactics keeps cones the same and varies elsewhere; Invisible Inc via alarm pace.

---

## 4. Distractions (owner priority)

### 4.1 Stimulus model
| Question | Practice | Source |
|---|---|---|
| Sound vs sight cue | Two senses only; everything else is a tagged source (MotN 60 types). Thrown object is both: a sound where it lands and, in Crytek's TTPS, a "thrown object seen moving" visual stim | MotN read; Crytek read |
| Priority | Integer per source kind; higher replaces lower; equal = newest wins; one interest per NPC, no queue | MotN read; Blacklist "radius and priority" read |
| Stacking | Same sense + kind + close = refresh the current interest (footsteps) instead of a new one; a source is noticed once per NPC; investigated sources are removed | MotN read |
| Hostile vs distraction | Hostile stimuli (gunfire, explosion) → aggressive search; distraction stimuli (bottle, knocked prop) → cautious, phase 1 only | Welsh read |
| Recency of changed objects | Event with a lifetime; recent change suspicious, old one not | Blacklist read |

### 4.2 Who reacts and how
- **One goes, one holds, others glance.** MotN roles (sentry barks and waits, investigator goes, bystanders glance); TLOU Investigator ticket (one); Welsh: limiting cautious investigators to one "can dramatically change the feel ... peel targets away from a group"; Blacklist conversation pairs ("go check it out") and the claim-first-witness rule for changed objects.
- **Investigate, then reset.** Blacklist: stop, look, line, walk through, sweep. Hitman: guard picks the coin up and returns to the routine. Our layer-1/C10 code: guards relight switches and close doors they find tampered (`fix` in reactions.ts). Devices (phones, printers, radios) are smart objects whose reset is the use action.
- **Missing investigator.** Welsh: if the investigator does not return in time, spawn a stimulus at his position for allies; MotN "missing partner" interest; Blacklist "Are you ok over there?".

### 4.3 Abuse limits and diminishing returns
- Hitman (player-observed): a guard who already reacted to your coin only turns his head next time. Players still call the coin overpowered (Kotaku): there is no escalation, only a cooldown.
- Blacklist: changed-object events have long cooldowns; disappearing-NPC event has a long cooldown "to avoid repetition and exploits"; conversation pair escalates on the second noise ("that wasn't the TV").
- Alien: behaviours unlock after repeated escapes (the world gets wiser), never after deaths.
- MGSV: habit-driven preparedness (helmets, lights).
- No source found a documented "Nth distraction in a zone → search" rule; that escalation ladder is our design (PROPOSAL §6.4).

### 4.4 Readability
- Show the sound: MotN rings; Desperados ranges per tool. Show the reaction: stage icon, a bark naming the cause the first few times (Blacklist tier 1), a guard-to-guard line when two are present (FEAR, Blacklist).

---

## 5. What this means for us (summary)
- Our FSM with rank-gated transitions is the shipped-games shape (TLOU skills, MGS phases). Keep it; add a stimulus layer (MotN), role tickets (TLOU/MotN), a search coordinator over a room graph and a coarse grid (Blacklist TEAS + Welsh + TLOU/Dishonored 2), a look controller, and a facility alert ladder (MGS/Invisible Inc).
- Our see-everything view makes MotN the closest model: show sound and intent, then make the AI honest and consistent.
- The LLM director maps to Alien's director: it sends NPCs to *general areas* and picks orders; the per-tick brain must still find the player with its own senses.
