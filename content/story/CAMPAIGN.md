# Campaign: 15 levels

Level ids match `levels/<id>.json` and the level manifest. Chapter 1 has full data; the rest are planned. Level names, ideas and star 2 and 3 goals come from `docs/ROADMAP.md` section 4. Gadgets are issued in the level and join the loadout when it is cleared. Throw noise and carry body are free from the start.

| Id | Chapter | Title | Location | Main objective | New mechanic taught | Gadget unlocked |
|---|---|---|---|---|---|---|
| c1-l1 | 1 Night Shift | Open Plan | Harbour Street office, floor 4 | steal, escape | move, interact, doors, keycard (no guards) | lockpick |
| c1-l2 | 1 Night Shift | Dead Hours | Harbour Street, server floor | steal, escape | fuse box and lights, vision cones, throw noise | knockout |
| c1-l3 | 1 Night Shift | Records Vault | Harbour Street, records wing | steal, escape | take-down, carry and hide body, uniform | none |
| c2-l1 | 2 Glass Tower | Stairwell | Headquarters annex, 2 floors | reach, escape | floors, stairs, vents | sleep dart |
| c2-l2 | 2 Glass Tower | Dress Code | Headquarters, HR floor | reach, escape | civilians as witnesses, disguise, captain questioning | taser |
| c2-l3 | 2 Glass Tower | Switchboard | Headquarters, switch room and roof pad | reach, escape | phones and radios, check-ins | smoke |
| c3-l1 | 3 Deep Grid | Camera Alley | Facility under the tower, corridors | sabotage | cameras, alarms | EMP |
| c3-l2 | 3 Deep Grid | Control Room | Facility, control room | sabotage | camera operator, terminals and hacking | door camera, noise maker |
| c3-l3 | 3 Deep Grid | Lockdown | Facility, coolant plant | sabotage | lockdown, pacing under pressure | radio jammer |
| c4-l1 | 4 Gala Night | Guest List | Gala hall, foyer and mezzanine | reach | crowds as cover, guest outfit | none |
| c4-l2 | 4 Gala Night | Schedule | Gala hall, wine room | target | VIP schedule, bodyguards, weapons | silenced pistol |
| c4-l3 | 4 Gala Night | Encore | Gala hall, exits | target | moving target, crowd blocking, lethal scoring | melee |
| c5-l1 | 5 Last Signal | Perimeter | Relay station, fence line | reach | drones | loud gun |
| c5-l2 | 5 Last Signal | Cell Block | Relay station, cell block | rescue | rescue and escort | none |
| c5-l3 | 5 Last Signal | Last Signal | Relay station, broadcast tower | steal, sabotage, rescue | multi-step objectives, scripted reinforcement wave | sandbox kit (full) |

Build-up: chapter 1 teaches walking, doors, noise, bodies. Chapter 2 adds height and cover identities. Chapter 3 adds machines that watch. Chapter 4 adds crowds and one moving target. Chapter 5 mixes everything.

## Contracts

Each level is one contract. The contract lives in the `contract` block of `levels/<id>.json` (no second file: one id, one loader, the validator already walks levels). Chapter task and twist live in `campaign.json` (`task` shown to the player, `twist` is a spoiler for the team). Story arc and twists: see `WORLD.md`.

```json
"contract": {
  "ref": "HO-0101",                      // HO-<chapter><level>, unique
  "type": "retrieve",                    // retrieve | reach | sabotage | target | rescue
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

Chapter 1 contracts (written): HO-0101 Open Plan, HO-0102 Dead Hours, HO-0103 Records Vault, all for Pellam & Strand. Chapter 2 written: HO-0201 Stairwell, HO-0202 Dress Code, HO-0203 Switchboard, all for Ostrel Freight. Chapters 3 to 5 come in later slices.

## Prologue, cast, ledger and documents

- `campaign.json` `prologue` names the first contract (HO-0100 Carbon Copy, `missions/harbour-4.json`). The validator copies it into `manifest.json`; the shell's `storyCatalog` puts it first, so "New contract" is the prologue.
- `cast` in a level file maps a map entity name to a character id (`"guard-marrow": "g-marrow"`). The prologue mission keeps its own `cast` list with `entity` and `id`. Chatter and the caught card name people through it.
- A character's `voice` holds its own lines per state (calm, suspicious, alert, each <= 70 chars). Two in three chatter picks come from `voice`, the rest from the shared pools.
- `ledger` in a level or mission file: `remitted` (what the Office received for the contract) and `tally` (Tally's pencil line on the receipt; `{remitted}` and `{paid}` are filled in). The prologue keeps the 4,800 received / 3,000 paid gap on purpose.
- `documents.json`: per level, the paper kind, rows and clue for each readable thing, keyed by the id the game uses (item, prop, optional objective or map entity). The words stay in the level or mission file. The field intel line of HO-0101 unlocks on the first chip picked up.
