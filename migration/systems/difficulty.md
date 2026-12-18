# Difficulty

Source: `detection.json` (difficulty, caught), `scoring.json` (difficulty multiplier), `game/packages/shell/src/screens/settings.ts`, `team/missions/CAMPAIGN-BIBLE.md` section 3. Owner rules: DESIGN.md 2026-12-16 (owner answers), 2026-12-17 (rewind, prologue difficulty kept, round 3 gameplay, UX and levels, difficulty direction, "Speed set B chosen"). Chapter 2-5 curve: `team/missions/CAMPAIGN-BIBLE.md` 3a.1-3a.5 and section 6 (E48).

## Modes (default Normal)

| | Easy | Normal | Hard |
|---|---|---|---|
| Detection fill | x0.75 | x1.0 | x1.3 |
| Rewind when caught (to the last calm moment) | unlimited, stars kept | 3 charges; costs the ghost star | none |
| Checkpoints (missions over 6 min) | yes | yes | none |
| Noise rings and last-seen ghosts / LAST SEEN mark | shown | shown | removed |
| Show all guards through walls | always on | setting | setting |
| Score multiplier | x0.8 | x1.0 | x1.25 |
| Sight-grace catch (off switch only) | 3 s | 1.5 s | 0 |

Star goals are the same on every mode; one best-stars record plus a "hard clear" badge. Difficulty is picked on a one-time card at the first new contract.

Assists (UX round 3, Celeste-style, any difficulty): detection speed 50-150%, game speed 70-100%, rewinds keep stars; an "assisted" stamp on the receipt, nothing else. The gameplay critic's wider per-difficulty knobs (reaction beat 0.6/0.4/0.25 s, check-in rate, search radius, a hard route variant) were an owner question and are not built.

## Level difficulty targets (bot soak, Normal)

Every level is soaked with three bot styles (ghost = careful, normal, reckless), 40 runs each.

**Speed set B retune done (2026-12-18):** every built level was re-soaked at the new speeds (figures in numbers.md "Soak" and the level files). The three findings are closed: c1-l3's 35% was a stale record and it is retuned; the 1.95 s lever win was a bot bug; the prologue's normal 72.5% comes from a route that skips the peek (owner question open, levels/prologue-carbon-copy.md). Still off the bible aim but inside the test bands: c1-l2 ghost 82.5 / normal 17.5 (after the loop 2 sim fix; the soak tool calls it "normal too hard"). After the loop 2 sim fix (chase 3.12 m/s, walk reach floor, 2026-12-18) c1-l3's normal is 25, inside its aim, and the prologue's reckless is 0, at its aim.

| Chapter | Ghost bot wins | Normal bot wins | Reckless bot wins |
|---|---|---|---|
| 1 (bible round 3: c1-l1 90-100 / 70-90 / under 30; c1-l2 60-75 / 25-40 / under 10; c1-l3 under 8 reckless) | 60-75% | 25-40% | under 10% |
| 2 | 65-80% | 30-45% | under 8% |
| 3 | 60-75% | 25-40% | under 5% |
| 4 | 60-75% | 25-40% | under 5% |
| 5 | 60-70% | 25-35% | under 3% |

Each non-breather level's ghost win time is at least 1.2x the last non-breather's. Breathers (c1-l1, c2-l1, c4-l1) sit lower on purpose; c5-l3 Day Rate sits a little lower (mastery). The prologue's difficulty is fixed as a tutorial opener (owner). **Since 2026-12-18 the rule has a test** (`ghost-time.test.ts`): it reads the campaign order and each sidecar's ghost median; each non-breather must be at least 1.2x the previous non-breather (now c1-l2 109 s -> c1-l3 280 s, 2.6x). **Breathers are skipped by the chain, not counted as a link** (settled 2026-12-18; the first version of the test counted c1-l1): a sidecar marks one with a written `"breather"` reason (c1-l1 has it; c2-l1 and c4-l1 need it when written). The test also checks c1-l1 is marked and that at least 2 non-breathers are chained. A level opts out only with a written `"ghostTimeRule": "n/a: ..."`; the prologue does (owner call 2026-12-18: at set B its 124 s median is longer than c1-l2's, and a tutorial is slow by nature).

Soak-band tests (levels round 3): each built sidecar carries a `band` block checked in the test suite (prologue ghost 30-90 / reckless 0-40, normal exempt; Open Plan ghost and normal 80-100, reckless exempt; Dead Hours ghost 50-85 / normal 15-50 / reckless 0-10, a 10-seed test with one seed of slack either side of the bible band), plus behaviour-over-time tests (guards reach their waypoints, lure windows last as long as designed).

Level guardrail: every level has at least 2 scripted winning routes with different entries; each must win 17 of 20 seeds with every wait shifted +-0.5 s (route-slack test). Since 2026-12-18 also: no guard post, patrol stop or clock spot on a prop, device or structure tile (`post-tiles.test.ts`; in 3D a guard posted on a chair stands on it, since no clip seats a guard). Re-timing scripted routes for a speed change may change waits and watch boxes, never weaken a check.

## Difficulty direction for chapters 2-5 (owner, 2026-12-17)

Source: DESIGN.md "Difficulty direction for chapters 2-5" and the iso occlusion owner answers (2026-12-17).

- Difficulty rises semi-exponentially across the campaign.
- Today a mission can be beaten by timing alone (wait for the guard to turn, slip behind him, move on). Later missions must stop allowing that and force the player to *make* an opening: distract a guard first, move or hide bodies, kill or redirect light, use the sandbox's props.
- The ghost and no-subdue rating stays: a perfect run (never seen, nobody subdued) is the hardest and best-scored way through.
- The sandbox is the means: every prop is a plug-and-play forge asset with sockets and states, so new opening-makers are data, not engine work.
- Done 2026-12-17: the mission director wrote the curve into CAMPAIGN-BIBLE.md 3a.1-3a.5 (next section).
- The lure forecast (from chapter 2) supports this curve as an assist: on for Easy and Normal, off on Hard; using it costs the ghost star.

## Chapter 2-5 curve: making openings (CAMPAIGN-BIBLE 3a, 2026-12-17)

Chapter 1 can be beaten by timing alone. From chapter 2 the levels take that away step by step; from chapter 4 no route is timing-only. The player must **make** the opening (distract first, move or hide a body, kill or redirect a light, use a prop). A body is an opening only for non-ghost runs, so the ghost route always needs the most distraction, light and prop work. Takedowns, the stun and guns never count as openers (they break the ghost star).

Terms:

- **Gate:** a crossing every ghost route of the mission must pass (a door, a lit band, a corridor between two posts). Each level's sidecar tags its gates.
- **Timing-only gate:** a gate the ghost bot crosses unseen with every opening-maker off, just by waiting for a gap.
- **No-blind-window zone (mutual cover):** a gate where two or more observers cover each other's backs so the crossing tiles are never blind for as long as a crouched crossing takes. Waiting never opens it.
- **Opening-maker:** a catalogue entry (below) used to change what a guard sees, hears or does. Two coins are one maker; a coin and a breaker are two.
- A maker that fires an existing stimulus through an existing verb (interact, throw) is neither a new system nor a new tool. A maker that adds a new guard reaction (cameras, masks, group lures, decoys) is the mission's one new system or tool, or waits.
- The lure forecast is an assist from chapter 2 (on Easy and Normal, off on Hard, costs the ghost star). Every target below is measured with it off.

### Per-chapter targets (semi-exponential)

| Target | Ch1 (baseline) | Ch2 | Ch3 | Ch4 | Ch5 |
|---|---|---|---|---|---|
| Timing-only gates, share of the mission's gates | up to 100% | at most 60% (breather c2-l1 80%) | at most 30% | 0% | 0% |
| Timing-only ghost wins (`ghost-timing` bot, 40 runs) | any | at most 40% (c2-l1 60%) | at most 15% | 0 of 40 | 0 of 40 |
| Minimum distinct makers on a ghost route | 0 (c1-l3's breaker is an optional clever route) | 1 in c2-l1, 2 in c2-l2 and c2-l3 | 2 in c3-l1, 3 in c3-l2 and c3-l3 | 3 in c4-l1 (breather), 4 in c4-l2 and c4-l3 | 5 in c5-l1 and c5-l2, 4 in c5-l3, 6 in c5-l4 |
| No-blind-window zones per mission | 0 | 1 | 2 | 3 | 4 (c5-l4: 3 plus the hunter) |
| Lure resistance | every guard takes every lure | repeat lures fade (existing abuse drop) | a guard who found a lure empty comes back on the next one with his partner watching him | civilians report thrown items; posted guards take only device lures, never a coin | the captain ignores thrown items; a knot sends one man and the rest stay (needs a group lure) |
| An unhidden body in a patrolled zone is found within | never (only c1-l3's roll call names the missing) | 90 s median (patrols cross at least half the floor every 90 s) | 60 s; cameras report bodies | 30 s; civilians and crowds report; hide spots only in staff zones | 20 s; a knot misses a partner within 10 s; roll calls count bodies; nearest hide spot at least 2 rooms away |
| Golden-path tiles dark at the start | 60% or more | at most 50% | at most 35% | at most 20% | at most 10% (c5-l3 about 0%, daylight) |
| A fixer restores a cut light within | 30 s | 25 s | 20 s | 15 s | 12 s |
| Light control the ghost route needs | optional | optional | at least 1 | at least 1 | at least 2 |

- The ghost / normal / reckless win bands above stay; they are measured with the full kit, so making openings is inside the ghost band.
- The ghost win time rule (each non-breather at least 1.2x the last) stays; openings add time on purpose.
- Breathers (c2-l1, c4-l1) take one fewer maker; from chapter 4 a breather is still never timing-only.

### Forced opening per mission

One guard setup per mission makes timing alone fail. Maker ids refer to the catalogue below; **bold** is the mission's one new system or tool.

| Mission | Why timing fails | Solved by | Needs |
|---|---|---|---|
| c2-l1 Stairwell | Corwin **posts** on the floor-2 landing facing the stair core; the floor-3 flight is in his cone | lift call bell (O10); a coin on the metal treads a floor up, heard through the core (O1, **floors**); a crooked floor sign (O11) | 1 |
| c2-l2 Dress Code | Zone: the print hub, covered by Rudd's 90 s loop and two clerks' desks; Corwin posts at HR records | kettle (O5) pulls Corwin; jam the print hub (O3); shut the glass-office blinds (O15); the **lanyard** only lets you stand there | 2 |
| c2-l3 Switchboard | Ashby faces the switch-room door through the serving hatch; Vane walks to the switch room on every missed ring; dawn lifts the roof shade | ring the lounge phone from a tapped line (O4, **phones**); answering the check-in is the system, not a maker; a roof radio (O6) | 2 |
| c3-l1 Camera Alley | Zone (machine): the section-3 camera pair sweeps out of phase; technicians' bench faces the junction | **tamper** a camera (O19) or the **EMP**; pull the technicians with a radio or alarm clock (O6, O7) | 2 |
| c3-l2 Control Room | Zones: the seated operator facing the door and the console post; a hub spoke watched in both **layout states** | breaker A drops a shutter (O18); the **noise maker** (O20) in a spoke; a printer jam or desk phone for the operator (O3, O4) | 3 |
| c3-l3 Lockdown | Zones: each valve room holds a masked pair facing each other, lit | steam vent (O22, **masks**); **smoke** (O21); cut the wing's lights (O13) | 3 |
| c4-l1 Guest List | Zones: host's lectern plus two door guards; the seating-room guard faces the plan; garden window under a lantern | take a glass to join a group (O25, **crowds**); cloakroom bell (O26); terrace lanterns off (O12) | 3 |
| c4-l2 Schedule | Zones: the formation covers its own back (rear bodyguard turns every 15 s), so Veyne's 4-tile earshot ring is never blind; every listening spot lit | draw a curtain (O16); phone off the hook or ringing (O4, one maker); waiter's tray (O25); turn the gallery lamp (O14); **moving person** is the system | 4 |
| c4-l3 Encore | Zones: Veyne never leaves the formation alone; kitchen guard and stage crew face the service door; cellar stair lit | forged stage-phone call (O4); rigging sandbag on an empty wing (O27, **accident objects**); fireworks mask window (O22 family); cut the cellar light (O13) | 4 |
| c5-l1 Perimeter | Zones: knots of three face outward; fence captain ignores throws; lightning every 20-40 s | flood the generator (O28, **group lure**); yard floodlights' breaker (O13); mast jammer (O29); hut radio (O6); rain mask zones (O22 family) | 5 |
| c5-l2 Cell Block | Zones: two cell guards face the ring from opposite ends; kit stripped | blanket-roll decoy (O30); Fenn asks for water (O31, **escort orders**); locker clerk's phone (O4); the meal state opens a cell bank (O18); a tin can from the mess (O1) | 5 |
| c5-l3 Day Rate | Zones: nothing dark by day; cleanup crew in pairs; Kestle faces the lobby | blinds (O15); planted traces as lures (O17, O32); lunch group (O25); day desk phone (O4); no new system | 4 |
| c5-l4 Last Signal | Hunter tracks noise and the last-seen tile; squads cross the deck at 20 s and 40 s; deck 3 floodlit | noise makers (O20); smoke (O21); empty lift cage as a decoy (O10); deck hatch noise drop (O33); wind mask zones (O22 family); deck-3 floodlight breaker (O13) | 6 |

### Opening-maker catalogue (32 entries, O1-O33; O24 unused on purpose: bodies are never bait)

Forge: **have** = spec exists with its states; **state** = spec exists, needs a new state; **new** = new forge asset. Asset status as of 2026-12-17 is in asset-inventory.md section 0.

| Id | Prop and change | Forge | Guard reaction | Counter-play | First |
|---|---|---|---|---|---|
| O1 | coin or can thrown | have | one investigator walks over, pockets it | one use per spot; repeats fade; ch4 posted guards ignore coins; ch5 captain ignores all throws | P |
| O2 | bottle smashed | new | investigate, then search | shards stay as a permanent trace | ch2 |
| O3 | printer jammed | state | staff first, else a guard fixes it for 3 s | a busy floor sends the wrong person; a power cut stops it | c1 |
| O4 | desk phone rings or is left off the hook | state | staff first, else a guard answers | per-phone cooldown; rings after 2 s; from c2-l3 needs a tapped line or the handset | c2-l3 |
| O5 | kettle switched on | new | nearest guard switches it off | 3-tile reach; only a guard near a kitchen hears it | c2-l2 |
| O6 | portable radio on | new | go and switch it off; may search | plays until found; the guard looks round for 4 s | ch2 |
| O7 | alarm clock set | new | go and switch it off | 15 s delay, shown on the face | ch3 |
| O8 | television on | new | go and switch it off; the glow is a sight cue | the glow lights the tiles in front of it | ch4 |
| O9 | vending machine eats a coin | have | the snacker checks for his coin | one trait guard only | c1-l3 |
| O10 | lift called or sent empty | state | the guard walks to the shaft and waits 8 s | arrival time is public; the c5-l4 hunter learns after one use | c2-l1 |
| O11 | floor sign knocked crooked | new | a tidy guard straightens it for 4 s (sight cue, needs light) | only tidy-trait guards | c2-l1 |
| O12 | light switch off | have | walks to the switch and relights | the dark room is seen from outside; relight time per chapter | P |
| O13 | breaker cut | have | the fixer restores it | everything on the circuit stops too | c1-l2 |
| O14 | desk lamp turned or off | state | a guard who knows the room turns it back | a trace; a turned lamp can light your tile | ch2 |
| O15 | window blinds shut | new | none; cuts a view through glass, or makes dark by day | a guard passing shut blinds that were open opens them | c2-l2 |
| O16 | curtain drawn | new | none; makes cover | guests and bodyguards within 4 tiles glance at it | c4-l2 |
| O17 | door left ajar or shut | have | a guard checks a door that should be shut | a trace; a lure only for the c5-l3 crew | c1-l1 |
| O18 | shutter dropped or cell bank switched | have | a guard shut in waits, then radios | re-opened 20 s later; shown on the hall map | c3-l2 |
| O19 | camera turned or blanked | new | technicians walk to fix it | their walk crosses your bypass; EMP has 3 charges | c3-l1 |
| O20 | noise maker placed | new | investigate | a trace if found unfired; 3 charges | c3-l2 |
| O21 | smoke thrown | new | guards inside are blind and hold | blinds you too; reads as alarm-grade (search) | c3-l3 |
| O22 | steam vent (also rain, wind, fireworks zones) | new | guards inside lose sight and hearing | hides your steps but also the guard | c3-l3 |
| O23 | body hidden (non-ghost only) | have | roll call, partner or patrol misses him | always costs the ghost star; discovery time shrinks per chapter | c1-l3 |
| O25 | glass taken from a tray | new | none; join a walking group or stand at a station | must move with the group | c4-l1 |
| O26 | desk bell rung | new | staff, else the nearest guard, walks over and waits 5 s | once per 60 s | c4-l1 |
| O27 | rigging sandbag dropped | new | search at the drop | one use; under a person it is a costed accident | c4-l3 |
| O28 | generator flooded (floodlights die) | new | a whole knot walks to it | the captain stays; restore 12 s in ch5 | c5-l1 |
| O29 | drone jammer planted | new | drones lose one sector | one jammer, one sector | c5-l1 |
| O30 | blanket-roll decoy in a bunk | new | the count passes your cell | holds one roll call; a close look (1 tile) sees it | c5-l2 |
| O31 | Fenn asks for water | none (order) | the ring patroller walks to medical | once per 120 s; Fenn must be in a cell or bed | c5-l2 |
| O32 | chair turned (deliberate trace) | state | the c5-l3 crew walks to it | only the crew cares | c5-l3 |
| O33 | deck hatch opened | new | search at the hatch | one use; the hunter learns hatches | c5-l4 |

Each maker is data: a forge prop with states and a socket, plus a stimulus row in `content/design/distractions.json`. New rows needed: `kettle_boil`, `lift_bell`, `sign_crooked`, `lamp_moved`, `chair_moved`, `door_ajar`, `bell_ring`, `sandbag_drop`, `noisemaker_ring`, `hatch_drop`; others need an engine need (E17 masks, E19 cameras, E23 layout states, E38 accidents, E40 drone sectors, E41 group lures, E42 roll-call counts).

### How it is measured (bot soak, engine need E48)

- **M1 timing-only rate:** a new bot style `ghost-timing` (the ghost style with no throws, no sidecar levers, no device verbs, no takedowns, no forecast), 40 seeds on Normal. Caps per the table above; 10-seed test band: ch2 at most 5 of 10 (c2-l1 7), ch3 at most 2, ch4-5 0. Calibration: it must win at least 40% on c1-l2 and c1-l3, where timing is meant to work.
- **M2 opening dependence:** full ghost band minus the `ghost-timing` rate: at least 25 points in ch2, 45 in ch3, the whole band from ch4.
- **M3 makers per winning ghost run:** distinct maker ids counted per win (player-caused stimuli, power cuts, lights off, device triggers, layout switches, masks entered, social stations); the median must reach the mission's minimum.
- **M4 ablation:** each maker the golden route needs is turned off in the route-slack test; the route must fail at least 17 of 20 variants.
- **M5 coverage sweep:** headless over one guard cycle (capped at 120 s) per tagged zone; the longest blind stretch on the crossing must be shorter than a crouched crossing.
- **M6 body pressure:** a scripted body at sampled tiles outside hide spots; median time to `body_found` under the chapter target.
- **M7 light:** share of golden-path tiles under the dark band (light 150) at the start, and the fixer's restore time.
- The soak writes `soak.timingOnly`, `soak.makersMedian` and `soak.noBlindZones` into each sidecar. **E48** = the `ghost-timing` style, the per-run maker counter, the coverage sweep, and `gate` / `noBlindWindow` tags in the sidecar schema; first needed at c2-l1 (soak only). Not built yet.

## 3D translation

Same knobs. 3D adds aim and movement skill, so Easy may need extra assists (aim assist, slower guard turns, stronger audio cues).
