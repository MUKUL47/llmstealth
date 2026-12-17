# Wall occlusion and plan preview in the 3D iso view

Research note, 2026-12-17. Question from the owner: in the fixed-camera 3D isometric view, walls hide the player and the guards. What should the player be shown, and should the game show how a plan will play out? Ghost Ledger is not first person. It is a single-protagonist, real-time stealth game with a deterministic sim.

Sources are listed at the end. A claim marked *[memory, not verified]* comes from general knowledge and was not confirmed by a source this round. Treat it as a lead, not a fact.

## 0. Separate two meanings of "hidden"

In 2D there was one question: does the player know about this guard? The 3D camera adds a second question: can the camera see this pixel? These are separate, and mixing them causes most of the trouble.

- **Knowledge hiding** is a game rule. The owner's Option B (DESIGN.md, 2026-12-17) says guards, cones and bubbles behind closed doors or walls are hidden until a door opens or the player peeks. A last-seen ghost fades where a guard was last seen. Sound always passes: footstep pulses carry position only, with no cone or facing. The map layout is always known. "Show all guards" is an accessibility setting.
- **Camera occlusion** is a rendering accident. A wall stands between the lens and something the player is entitled to see.

The rule that follows: **rendering must never hide what the rules allow the player to know, and rendering must never reveal what the rules hide.** Every technique below is judged against that rule.

## 1. Occlusion techniques

**Cut-away, or walls down.** Camera-side walls and tall props are cut to a stub, so the plan reads like a dollhouse. The Baldur's Gate 3 forum names Divinity: Original Sin 2 as one of the games that remove walls near the camera [S11]. The forge already has this: `scene-player.js` cuts every camera-side wall and tall prop to about 0.9 m by default ('walls-down'), with an optional focus room and a 'walls-up' photo mode. The round-4 art critic measured the cost of a single-room focus: other rooms were only 0-42% visible, and guards there read as flat cut-outs. Their verdict was walls down level-wide by default (round4-art A4-1, AI4-1).
- Cost: near zero at runtime, since it only toggles visibility. The data (`cutFor`, `cutBand`) already exists.
- How it reads: clear, and it matches "map layout always known."
- Downsides: you lose the sense of height and enclosure. Cut prop caps must not be black (A4-2).
- Fit: **best fit for a fixed iso camera in a browser.**

**Roof lift.** A roof or upper floor hides while the player is inside. XCOM players report roofs flipping between transparent and solid during animations [S10]. Generic engine threads describe the same fade-roof-when-inside pattern [S12].
- Cost: low.
- Fit: needed only when levels gain floors or roofs (c2-l1 floors, the c5 outdoor decks). Until then walls down covers it.
- Watch for: flicker on boundaries. Add hysteresis, with a delay before a roof comes back.

**Dither or fade of the occluder.** A wall between the camera and a character turns to a screen-door dither or alpha. This is common in action RPGs *[memory, not verified: Diablo IV and Hades fade or outline]*. The forum thread offers an outline behind walls as the alternative [S11].
- Cost: per-pixel discard in the wall shader plus a screen-space test per character. That is cheap, but every wall material needs a variant.
- How it reads: good for a single hero, noisy with many guards. On a fixed camera with walls down it rarely triggers, since only the outer back walls and stubs remain.
- Fit: **backup only,** for the full-height outer walls and for photo mode.

**X-ray outline, or silhouette.** The hidden part of a body draws as a role-coloured rim. The forge does this with a fresnel rim plus a 1-in-4 dither, using `depthFunc GreaterDepth`. Round 4 flagged fragments, such as "pink trousers" behind desks. The fix is to x-ray only behind occluders of 1.2 m or more, or to draw the whole outline once any part is hidden (A4-8).
- Cost: one extra draw per character, which is fine for about 10-20 characters.
- How it reads: very clearly says "someone is there."
- **Danger:** it can leak knowledge. A guard the rules hide must not get an x-ray. See section 2.

**Line-of-sight fog** (Monaco style). Rooms outside the character's view collapse to a plain plan. Reviews describe the jarring switch between a "basic outline" and the "fully realized room" as you enter and leave [S8]. One character, the Lookout, reveals all guards and nearby room layouts [S8].
- Cost: a vision mask pass, which the 2D game already computes.
- Fit: Ghost Ledger already uses the softer form, with layout known and characters hidden. Do not dim whole rooms on top of that.

**Recommendation for the base.** Walls down level-wide is the default. Use x-ray only on the player and on guards the player currently knows about. Use dither only for remaining full-height walls. Add roof lift once levels have floors.

## 2. Information display for stealth

### What the genre shows

- **Shadow Tactics** shows vision as a cone. It shows only one cone at a time, on purpose: it is the "single half-hidden information" in a game of "almost perfect information," and it keeps the screen clean. Zones have sharp edges, with no gradients. A hatch pattern keeps the zones readable where height or cover breaks the cone [S1].
- **Commandos Origins** also limits you to one cone at a time [S5]. Its zones are solid (spotted at once) and lined (crawl through) [S6].
- **Desperados III's** pillar is to "give the player as much information as possible" so players "know why their plan fails." It added off-screen guard markers [S3].
- In **Desperados III,** clicking a guard shows his cone. The cone fills yellow and then red as detection rises [S4].
- **Mark of the Ninja** shows sound as rings sized by loudness. The system exists because testers "couldn't make sense of the game" without it [S9]. Its light is binary, with no meter [S9].
- **Into the Breach** shows every enemy's next action. Its designers "sacrifice cool ideas for the sake of clarity every time," and animated previews beat text "a thousand times" [S13].
- **XCOM 2** is a warning: it never shows which tiles you will see from a move, so exposure is a guess [S14].

### Ghost Ledger already has most of this

The 2D decisions carry over unchanged:
- crisp cones clipped by walls;
- a detection wedge;
- footstep pulses through walls;
- an aging last-seen ghost;
- torchlight under doors;
- a 2 s door peek;
- an alarm marker.

### What to show, and when

| Information | When |
|---|---|
| Cone of every *known* guard | Always. This differs from Mimimi's one cone, because the game is single-protagonist and real-time, and the 2D build already shows all cones. If clutter shows in the larger chapter 4-5 levels, fall back to "nearest 3 plus hovered." |
| Detection wedge or arc over the guard | Always, while it is filling |
| Sound rings | On the player's own noise. Guards' heard steps are pulses only. |
| Last-seen ghost | Always, fading. Removed on hard. |
| Guard route | On demand only (section 3) |

### Hidden guards and fairness

- **The x-ray silhouette is a knowledge display, not just a rendering fix.** Apply it only to guards that Option B counts as known: in line of sight, revealed by a peek, or behind an open door.
- A guard behind a wall that the *camera* can't see but the *player character* can see gets the x-ray.
- A guard the *character* can't see gets nothing but the existing traces: pulse, ghost and torchlight under the door. This holds even when the camera could see him over the wall stub.
- In the cut-away, that last case is the common one: with walls at 0.9 m, the camera sees into every room. So **hidden guards must be removed from the scene (or drawn as the trace only) by game rule, not left to geometry.**
- The forge viewer today shows every character, so the game layer needs a "known" flag per guard that drives visible, x-ray or trace-only.

## 3. Plan preview ("how it plays out")

### Options, lightest to heaviest

1. **None.** The player reads cones and rhythms in real time, as in the current 2D build. That is enough for timing-only routes, which is chapter 1.
2. **Guard route ghost on demand.** Hold a key, or hover a known guard, to show his next N seconds as a faint path with a few facing ticks. It is like Invisible Inc's path display, which players use and sometimes find stale after moving [S7]. Invisible Inc lets players spend resources to predict guard movement [S15].
3. **Lure outcome preview.** While aiming a throw or choosing a lure (light switch, phone, noise maker), show which known guard will react, his walk to the spot, and where he will face when he gets there. This is Into the Breach's telegraph applied to one verb [S13].
4. **Timeline scrub.** Drag time forward and watch every guard move. Door Kickers plans whole paths with go-codes [S16][S17], but it is a squad planner, and its runs start from a full pause.
5. **Shadow Mode or Showdown queued actions.** Pause, queue actions, and run them together [S2][S4][S18]. On Desperado difficulty time does not stop [S4]. Mimimi built this for *several* characters acting at once. With one protagonist, its value shrinks to "queue one action and fire it on a key."

### Why the sim makes 2 and 3 cheap

The sim is deterministic: the 2D and 3D renderers match tick for tick, and the bot already plans with predicted cones (DESIGN.md). The game also has rewind and checkpoints, so state snapshots exist.

To build a preview, copy the state, apply the hypothetical action (or none), and step the copy 100-200 ticks (5-10 s) headless. Then draw the known guards' positions and facings from the copy.

Three caveats:
- **The LLM director breaks the forecast.** A director order can change a route mid-preview. Run the preview with the director off and label it "routine." That honestly tells the player "if nothing changes."
- **Previews must follow Option B.** Only guards known now, or the guard the lure would pull, are drawn. The preview must not become a wall hack.
- **Name clash.** The bible's "Previews: at most one per mission" means a glimpse of a future system. Call this feature something else, such as "read" or "forecast."

### Tie to the difficulty curve

The owner wants chapters 2-5 to stop allowing timing-only routes and to force the player to *make* openings: distract, move bodies, kill light. Every one of those is a "what will the guard do if I do X" question.

Without a forecast, the player learns by failing and rewinding. Rewind exists, but it is the costly teacher. A lure forecast turns that trial and error into a read, which is what Into the Breach and Mimimi aim for. It also lets difficulty rise in a fair way: puzzles can get harder because the player can check their idea.

The forecast can be scaled by difficulty:
- easy: on for any lure;
- normal: only for guards you can see;
- hard: off, matching how hard already removes rings and ghosts.

### Recommendation

**First slice: option 2, the route ghost on hold.**
- Hold a key (no pause on normal) to draw each *known* guard's next 6 s routine as a dotted floor path, plus an end-facing tick.
- It serves today's timing levels, needs no new sim verbs, and checks that the fork-and-step forecast holds frame budget in the browser.
- Cost:
  - game: S-M (state copy, a headless step loop and a line draw, computed once on key press and refreshed every 0.5 s);
  - forge viewer: S (a dashed floor-line material only).

**Later (chapter 2 onward): option 3, the lure forecast,** on the aim reticle and on lure interactables.
- It is the direct support for "distract first" missions.
- Cost:
  - game: M (apply the lure to the copy, pick the affected known guard, draw the walk plus the predicted cone at arrival);
  - forge: S-M (a ghost-cone variant of the existing clipped fan);
  - tests: one core test that the forecast matches the real run with the director off.

**Not recommended:**
- **Timeline scrub,** because it removes real-time tension and over-promises against the director.
- **Full Shadow Mode,** because one protagonist gains little.
- A slow-motion "tactical look" as an assist setting is worth a later look.

## 4. Recommendation table

| Technique | When it's on | Reference game | Cost (game / forge) |
|---|---|---|---|
| Walls down level-wide, back outer walls full | Always; 'walls up' in photo mode | Divinity OS2 [S11]; forge critic AI4-1 | S / done (switch the default to level-wide) |
| Coloured cut caps (no black) | Always | forge critic A4-2 | 0 / S |
| Roof or upper-floor lift with hysteresis | When the player is inside a roofed or upper area (from c2-l1) | XCOM [S10] | S / S |
| Dither on remaining full walls | Only when a full wall covers the player | action RPG fade *[memory]*, outline idea [S11] | S / S |
| X-ray rim, full body, behind occluders of 1.2 m or more | Player always; guards only while *known* | forge rim; critic A4-8 | S (known flag) / S |
| Hidden guard = traces only (pulse, ghost, torch under door) | Whenever Option B hides him, even if geometry would show him | Ghost Ledger 2D rule; Monaco guard reveal as a counterexample [S8] | S / 0 |
| All known guards' cones, crisp, clipped, with a detection wedge | Always; fall back to nearest 3 plus hovered if crowded | Shadow Tactics zones [S1], Desperados fill [S4] | 0 / S (critic A4-5: thicker fill and rim) |
| Off-screen markers for known guards | Always | Desperados III [S3] | S / 0 |
| Route ghost, 6 s, known guards | Hold key (first slice) | Invisible Inc path [S7] | S-M / S |
| Lure forecast (who reacts, walk, facing on arrival) | While aiming a lure; scaled by difficulty, off on hard | Into the Breach telegraph [S13] | M / S-M |
| Queued action or timeline scrub | Not planned | Shadow Mode [S18], Door Kickers [S16] | — |

## 5. Owner questions

1. Should hidden guards vanish completely in the 3D view? With walls cut low, the camera can see into every room. The rule-based answer is that a guard the character can't see is drawn only as traces (pulse, ghost, torch under door), even though the room is open to the camera. Do you agree?
2. For the first slice, should the route ghost run in real time while a key is held, or should holding the key also slow time to about 0.25x?
3. Should the lure forecast be part of the core game from chapter 2, or an assist that costs the ghost star or an "assisted" stamp?
4. Should all known cones stay on at once, as in the 2D build, or follow Mimimi's one cone at a time (nearest plus hovered)?

## Sources

- [S1] Game Developer, "Game Design Deep Dive: Dynamic detection in Shadow Tactics": https://www.gamedeveloper.com/design/game-design-deep-dive-dynamic-detection-in-i-shadow-tactics-i-
- [S2] Shadow Tactics Shadow Mode, one action per character (search summary of reviews): https://www.destructoid.com/?p=194028 and https://gamespot.com/reviews/shadow-tactics-blades-of-the-shogun-review/1900-6416593/
- [S3] Game Developer, "Designing the real-time stealth and combat of Desperados III": https://gamedeveloper.com/design/designing-the-real-time-stealth-and-combat-of-i-desperados-iii-i-
- [S4] Gamepressure, Desperados 3 Showdown mode and exploration guides: https://www.gamepressure.com/desperados-iii/showdown-mode/zfe2ec and https://www.gamepressure.com/desperados-iii/exploration-and-sneaking/zdd045
- [S5] The List, Commandos Origins review (one cone at a time): https://list.co.uk/news/commandos-origins-game-review-challenging-wwii-strategy-46604
- [S6] Epic Games Store, Commandos Origins tips (solid and lined cone zones; walls and doors block): https://store.epicgames.com/news/commandos-origins-guide-tips-survive-behind-enemy-lines
- [S7] Steam discussion, Invisible Inc guard path display: https://steamcommunity.com/app/243970/discussions/0/2673382644944535921 ; peeking practice: https://www.pcgamer.com/au/invisible-inc-review-early-access
- [S8] Monaco reviews (outline vs full room; Lookout reveals guards): https://gamespot.com/reviews/monaco-whats-yours-is-mine-review/1900-6407438/ and https://www.pcgamer.com/monaco-whats-yours-is-mine-review
- [S9] Game Informer, Afterwords: Mark of the Ninja: https://www.gameinformer.com/b/features/archive/2012/10/15/afterwords-mark-of-the-ninja.aspx ; PC Gamer, five rules: https://www.pcgamer.com/stealth-game-design-mark-of-the-ninja
- [S10] Steam / Giant Bomb XCOM roof transparency reports: https://steamcommunity.com/app/200510/discussions/0/1639793203764504443 and https://www.giantbomb.com/xcom-enemy-unknown/3030-37152/forums/xcom-pc-graphical-bugs-563866/
- [S11] Steam, Baldur's Gate 3 thread on wall removal (cites Divinity 2) and outline-behind-wall idea: https://steamcommunity.com/app/1086940/discussions/0/3811785047377002290
- [S12] Unreal forums, roof hiding in top-down maps: https://forums.unrealengine.com/t/how-to-make-rooftops-invisible-in-top-down-maps/1998539
- [S13] Game Developer, Into the Breach dev on UI design: https://www.gamedeveloper.com/design/-i-into-the-breach-i-dev-on-ui-design-sacrifice-cool-ideas-for-the-sake-of-clarity-every-time-
- [S14] Game Developer, "XCOM 2 and vision: the cost of an illusion": https://gamedeveloper.com/design/xcom-2-and-vision-the-cost-of-an-illusion
- [S15] Game Developer, "The problems of modern stealth design, and how Invisible Inc. solves them": https://www.gamedeveloper.com/design/lesson-the-problems-of-modern-stealth-design-and-how-invisible-inc-solves-them
- [S16] Wikipedia, Door Kickers 2: https://en.wikipedia.org/wiki/Door_Kickers_2:_Task_Force_North ; go codes: https://gameplay.tips/guides/8846-door-kickers-2.html
- [S17] Wikipedia, Door Kickers (pause re-enters planning): https://en.wikipedia.org/wiki/Door_Kickers
- [S18] Wikipedia, Shadow Gambit: The Cursed Crew (Shadow Mode pauses to queue commands): https://en.wikipedia.org/wiki/Shadow_Gambit:_The_Cursed_Crew
- Internal: DESIGN.md (Option B, footstep pulses, art round 3 traces, difficulty direction); team/missions/CAMPAIGN-BIBLE.md section 3; ~/mukul/asset-forge/viewer/scene-player.js; ~/mukul/asset-forge/critique/round4-art.md (A4-1, A4-2, A4-5, A4-8, AI4-1).
