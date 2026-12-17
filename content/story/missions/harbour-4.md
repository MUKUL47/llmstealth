# Mission harbour-4: Carbon Copy (contract HO-0100)

The first playable mission, on map `game/maps/harbour-4b.json` (Harbour Street, floor 4; the old layout `harbour-4.json` is the extra harbour-4-classic). Data: `harbour-4.json` in this folder; all player-visible text is in `strings/en.json` under `harbour4.*`.

## Where it sits

A prologue, before chapter 1 "Night Shift". It is Tally's first contract ever, and Lantern calls it an interview. The client on the card is the Office itself ("Internal. Consider it an interview."). That is the whole campaign's twist hiding in plain sight on job zero: the Office was the client from the first night.

Ref `HO-0100`: chapter 0 would be odd in the `HO-<chapter><level>` scheme, so `00` reads as "before the books open". It is not in `campaign.json` yet, so the story validator does not walk it; it unlocks `c1-l1`.

## The drop

The dossier card arrives on a dry-cleaning ticket, pinned inside a coat Tally never owned.

## Briefing (Lantern)

> Your first contract. Consider it an interview.
> {company} facilities, Harbour Street, floor 4.
> The manager keeps a cheque stub book. Bring it to me.
> Count the exits.

Dossier lines: two guards (one walks the corridor, one sits by a side door); the manager's office is locked and its keycard lives on a desk; the fire stair is the way out and its alarm has been off since March.

Handler intel: "Bring the book. What it says is not part of the contract." Lantern doesn't lie, but leaves things out. Here what's left out is the book's content.

## Objectives

| Id | Type | Text | Engine params |
|---|---|---|---|
| `take-stub-book` | steal | Take the stub book from the manager's office | item `stub-book`, zone `manager` |
| `escape` | escape | Leave by the fire stair | zone `fire-stair`, target `exit-stair`; requires `take-stub-book` |
| `read-backup-log` (optional) | interact | Read the backup log on the server room terminal | target `terminal-server`, zone `server` |

Two routes into the manager's office. The quiet route: take the keycard from the desk at (7,1) and go round by the hall door (`door-manager`, locked with `key.manager`). The bold route: walk past Kestle at the side door (`door-manager-side`). The optional terminal is in the server room, which is off the hall, between the office and the stair. The player passes it either way, but only a curious player stops.

Stars: 1 finish (escape with the stub book), 2 ghost (nobody sees you), 3 allOptional (read the backup log). Fee 2000, ghost bonus 600, optional bonus 400. This is lower than chapter 1 because it is an interview.

## The item and why it matters

**The stub book** is the carbon copy cheque stub book of Gil Haskett, Tidewell's facilities manager.
- Pick-up note: "Carbon stubs. Every one paid to Tern Works. Every one 4,800.00."
- Read note: "The last stub is signed and blank. A signature waiting for a number."

Why it matters:
- **First sight of Tern Works.** Lantern says nothing about it. In c1-l3 Lantern says "Tern Works. Remember it." On a replay that line reads as: Lantern knew Tally had already seen it.
- **The signed blank stub** sets up the campaign: a signature that comes before the amount. Chapter 2 finds signatures with no person behind them, and chapter 3 finds orders signed before they are bought. It also brushes Tally's private scar, signing off without reading. It is never explained.
- **Why the Office wanted it.** The Office owns Tern Works (the chapter 5 twist). Job zero was the Office cleaning its own trail, and it tested whether the new auditor would read the stubs. In chapter 5 the stub book is the first exhibit in the saboteur file: Tern Works paper, carried out of a Tidewell office by Tally.
- **The optional log** shows `Approved: auto`. It is the first trace of the machine account that chapter 2 names (SVC-GF-07).

## Notes and props (placement for levels)

| Id | Kind | Where | Text |
|---|---|---|---|
| `note-keycard` | sticky note | on `keycard-manager`, (7,1) | Gil's card. Back in his drawer by 7 or he counts the pens again. |
| `note-whiteboard` | whiteboard | open plan, west wall, tile (0,5) | DAYS SINCE LAST AUDIT: 412. Someone has crossed it out: 413. |
| `note-phone` | phone message slip | manager's desk, (20,2), next to the stub book | While you were out: Tern Works rang. Same amount. Said you'd know. |
| `note-crate` | crate label | storage crate at (11,13) | TERN WORKS - MAINTENANCE SUPPLIES. Light as air. Invoiced as full. |
| `note-stair-sign` | door sign | on `door-stair`, (17,11) | FIRE EXIT. DOOR ALARMED. Underneath, in biro: it isn't. |

The terminal text for `read-backup-log` on `terminal-server` at (20,10): "BACKUP EXCLUDE: MGR-04. Requested by: Tern Works maint. Approved: auto."

The crate and the phone slip are a small audit trail. A player who reads them all gets the shape of the fraud before the contract explains anything.

## Cast

| Entity | Name | Traits | One line |
|---|---|---|---|
| `guard-patrol` (route `r-corridor`) | Brannock | methodical, slow, distracted | Walks the corridor like he is paid per step. Stops at the end to look at nothing. |
| `guard-post` (13,4), by the side door | Kestle | veteran, still, sharp-eyed | Twenty years on posts. Barely turns a page, never misses a shadow. |
| `civ-break` (7,12) | Noor | headphones, tired, witness | Night IT contractor. Noodles, headphones, a backup that ends at four. |
| none (absent) | Gil Haskett | absent | Facilities manager. Not here. Signs things early to save time. |

Barks (calm, one each): Brannock "Forty-one steps. It was forty last night. Who moved the wall?"; Kestle "Sit long enough and the building tells you everything."; Noor "Eighty-one percent. Come on. Come on."

Noor is waiting for the backup that skips the manager's office. She is the only person on the floor doing honest work. Her headphones suit a soft-hearing trait, if design wants one.

## Debrief and receipt

Debrief (Lantern):
> The stubs are all the same amount. You noticed. Good.
> Interview over. You are on the books. Ours, for now.

Receipt by play style:
- ghost: "Nobody saw you. I will remember it for both of us."
- nonLethal: "Everyone on floor 4 went home. The file notes it."
- lethal: "Your file opens longer than most."

The lethal line plants the file on the first night. In chapter 5 the Office builds its saboteur from that file.

## Mood (for audio)

A late-night office: air handling, a fluorescent tube buzzing over the west desks (lamp-4), and a server room that hums a semitone higher. Patient and a little lonely, with no menace until a guard turns. The fire stair has a cold, echoing release. The book is something you hold your breath for, not a set piece.
