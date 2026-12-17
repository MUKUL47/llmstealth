# Campaign: prologue + 15 levels

Level ids match `levels/<id>.json` and the level manifest. Chapters 1 and 2 have full data; the rest are planned. Mission shapes come from the mission bible (`team/missions/CAMPAIGN-BIBLE.md`, owner approved 2026-12-17). Gadgets are issued in the level and join the loadout when it is cleared. Throw noise and carry body are free from the start.

| Id | Chapter | Title | Location | Contract type | New mechanic taught | Gadget unlocked |
|---|---|---|---|---|---|---|
| c1-l1 | 1 Night Shift | Open Plan | Harbour Street, floor 4, the night after | noTrace (copy the drive, put it back; map change pending) | move, interact, doors, keycard; witnesses and traces (no guards) | lockpick |
| c1-l2 | 1 Night Shift | Dead Hours | Harbour Street, server floor | retrieve, out by another exit | wing power circuit, throw noise, floor surfaces, loop escape | knockout |
| c1-l3 | 1 Night Shift | Records Vault | Harbour Street basement and loading dock, before dawn | retrieve in a timed window | take-down, carry and hide body; shift change and time lock | none |
| c2-l1 | 2 Glass Tower | Stairwell | Headquarters annex, 3 floors | photograph | floors, stair sound, vents, photograph | sleep dart |
| c2-l2 | 2 Glass Tower | Dress Code | Headquarters, HR floor, working late | plant then collect | disguise as a social pass, access tiers, captain checks | taser |
| c2-l3 | 2 Glass Tower | Switchboard | Headquarters, switch floor and roof, dawn | eavesdrop | phones, check-ins you answer yourself, first drone (fixed line), wind | smoke |
| c3-l1 | 3 Deep Grid | Camera Alley | Cable gallery under the tower | plant (relay tap) | cameras, sweeps, tamper, moving cover | EMP |
| c3-l2 | 3 Deep Grid | Control Room | Facility, round control hall | retrieve (logs) | layout states (shutters), camera feeds, operator | door camera, noise maker |
| c3-l3 | 3 Deep Grid | Lockdown | Facility, coolant plant | sabotage, then escape | security clock with known steps, steam | radio jammer |
| c4-l1 | 4 Gala Night | Guest List | Gala venue, queue, foyer and terrace | swap (place card) | crowd blending, guest groups | none |
| c4-l2 | 4 Gala Night | Schedule | Gala hall, ballroom and gallery | tail | moving objective, earshot, bodyguard formation | silenced pistol |
| c4-l3 | 4 Gala Night | Encore | Backstage and wine cellar | extract (isolate, then put him back) | missing-person timer, accident objects | melee |
| c5-l1 | 5 Last Signal | Perimeter | Relay station yard, storm | reach + plant | hunting drones, weather, guard knots | loud gun |
| c5-l2 | 5 Last Signal | Cell Block | Relay station, cell block | escort (escape first) | captured start without kit, escort orders | none |
| c5-l3 | 5 Last Signal | Last Signal | Relay station, broadcast tower | broadcast | the hunter, hold-out, ending exits | sandbox kit (full) |

Build-up: chapter 1 teaches walking, doors, noise, traces, bodies. Chapter 2 adds height, cover identities and phones. Chapter 3 adds machines that watch and a building that changes. Chapter 4 adds crowds and a person who moves. Chapter 5 takes the kit away, then adds one hunter. Every mission is unique: objective, structure, space, signature mechanic, cast dynamic, opening and exit are checked against the matrix in `team/missions/CAMPAIGN-BIBLE.md` before a map is built.

## Contracts

Each level is one contract. The contract lives in the `contract` block of `levels/<id>.json` (no second file: one id, one loader, the validator already walks levels). Chapter task and twist live in `campaign.json` (`task` shown to the player, `twist` is a spoiler for the team). Story arc and twists: see `WORLD.md`.

```json
"contract": {
  "ref": "HO-0101",                      // HO-<chapter><level>, unique
  "type": "retrieve",                    // see config.json contractTypes
  "client": { "name": "Pellam & Strand", "presentedAs": "Audit firm acting for minority shareholders" },
  "summary": "Take the data drive from the records room.",   // <= 60
  "dossier": ["2 to 4 short lines, each <= 60"],
  "pay": { "fee": 3000, "bonuses": [ { "star": 2, "kind": "time", "amount": 800 } ] },
  "intel": [ { "id": "no-reason", "source": "handler", "text": "<= 80" },
             { "id": "hidden-chips", "source": "field", "item": "chip", "text": "..." } ]
}
```

- `pay.bonuses[].star` is 2 or 3 and its `kind` must equal that star's kind in `stars` (ghost, nonLethal, time, noAlarm, allOptional). Star 1 (`finish`) is the base fee. The bonus text on the card is the star's own text.
- `intel.source`: `handler` and `client` notes are on the card from the start; `field` notes unlock when the named item (`itemNotes` id) or optional objective is found.
- Objective ids, star kinds and level ids are unchanged, so the game's level manifest keeps working. `manifest.json` now carries `contract` {ref, client, type, fee} per level and `task` per chapter.
- Fees are plain integers; the UI picks the currency format.

Contract types (config.json `contractTypes`): retrieve, reach, sabotage, target, rescue, photograph, plant, eavesdrop, noTrace, swap, tail, extract, escort, broadcast. No two missions in a row share a type unless structure and threat differ (mission bible rules).

Chapter 1 contracts (written): HO-0101 Open Plan, HO-0102 Dead Hours, HO-0103 Records Vault, all for Pellam & Strand. Chapter 2 written: HO-0201 Stairwell (photograph), HO-0202 Dress Code (plant), HO-0203 Switchboard (eavesdrop), all for Ostrel Freight. Open Plan keeps type retrieve in its file until its map gets the copy terminal (team/inbox/levels.md). Chapters 3 to 5 come in later slices.

## Prologue, cast, ledger and documents

- `campaign.json` `prologue` names the first contract (HO-0100 Carbon Copy, `missions/harbour-4.json`). The validator copies it into `manifest.json`; the shell's `storyCatalog` puts it first, so "New contract" is the prologue.
- `cast` in a level file maps a map entity name to a character id (`"guard-marrow": "g-marrow"`). The prologue mission keeps its own `cast` list with `entity` and `id`. Chatter and the caught card name people through it.
- A character's `voice` holds its own lines per state (calm, suspicious, alert, each <= 70 chars). Two in three chatter picks come from `voice`, the rest from the shared pools.
- `ledger` in a level or mission file: `remitted` (what the Office received for the contract) and `tally` (Tally's pencil line; `{remitted}` and `{paid}` are filled in). The Office never prints `remitted` on its slip: it sits on a carbon the player turns over (E), with Tally's pencil line on it, in the hand font. Each remitted amount is a multiple of the 4,800 stub through chapter 1 (4,800, 9,600, 14,400, 19,200); chapter 2 switches to round amounts rising by 2,000 as the client changes. Chapter 1's pencil lines notice the number without concluding; chapter 4 is the proof (owner, 2026-12-17).
- `debriefBy` (lethal, witness, spotted, rewound; first match in that order) replaces `debrief` when the run shows that fact. `remark` is the authored fallback for the director's one-line debrief remark (at most 60 chars, checked for tone and names).
- `radio`: 3 to 5 Lantern lines per level, each on one trigger (`firstRead`, `near` + map entity `target`, `exitNoOptional`, `idle` after 30 s still, `failTwice` caught twice in one spot). Each speaks once per run and never during a chase.
- `itemNames` (level) or `items[].name` (mission): what the pickup toast calls an item.
- Chatter pools may hold `exchanges`: 3 to 4 overheard lines between two characters (`between`), speakers alternating. They play when both are calm and close.
- `documents.json` adds `aside` (Tally's note beside the printed paper), `mark` (the row of a log that matters) and `intel` (which field intel a read unlocks).
- `documents.json`: per level, the paper kind, rows and clue for each readable thing, keyed by the id the game uses (item, prop, optional objective or map entity). The words stay in the level or mission file. The field intel line of HO-0101 unlocks on the first chip picked up.
