# Story

Source: `content/story/WORLD.md`, `CAMPAIGN.md`, `campaign.json`, `missions/harbour-4.md`, `levels/*.json`, `documents.json`, `chatter/*.json`, `strings/en.json`, `config.json`. Story locked by the narrative lead and owner, 2026-12-16 and 2026-12-17.

## Title and names

**Ghost Ledger.** Company: **Tidewell Group** (facilities, logistics and "grid forecasting" for a harbour city). Agency: **Halyard Office**. Shell firm: **Tern Works**. Clients: Pellam & Strand (ch1), Ostrel Freight (ch2-3). Trademark checks are pending for the names.

## Setting and tone

Near future, one harbour city. Power, water and data run through a few private contractors. Offices look ordinary. Nothing fantastic: keycards, lifts, vents, drones, a bad coffee machine in every building. Tone: grounded and dry, understatement over jokes, bureaucratic calm; violence is allowed and priced, never glamorised; ghost and non-lethal play get a nod, kills get silence; no moralising.

## Theme and motif

- Theme: a clean job is always paid for by someone who was never counted.
- Motif: "Count the exits." Lantern ends every briefing with it. Care in chapters 1-4; in chapter 5 every exit was counted on purpose, and the three endings are the three exits.
- Tally wants the books to balance; fears being a line item (once signed off a report without reading it; never told on screen).

## The arc

| Ch | Title | Task | Twist |
|---|---|---|---|
| 0 | Prologue | Steal a cheque stub book ("an interview") | The client on the card is the Office itself; every stub is 4,800 to Tern Works; the last stub is signed and blank |
| 1 | Night Shift | Take off-book records from Harbour Street for Pellam & Strand | The ledger's biggest payer into Tern Works is the client |
| 2 | Glass Tower | Learn who signs for Tern Works (client Ostrel Freight) | The signature is a machine account of the grid system (SVC-GF-07) |
| 3 | Deep Grid | Sabotage the machine's cooling, take its logs | It schedules outages, and every cut is bought; next: the hospital district |
| 4 | Gala Night | Get Veyne alone, ideally alive | Veyne signs under duress; the buyer account pays Tally's own fee |
| 5 | Last Signal | Free Fenn, take the master key, broadcast | The Office owns Tern Works and built the trail to end on Tally; Lantern chose an auditor on purpose. Three exits = three endings |

## How a contract is told

1. A dossier card arrives (delivery changes per chapter: a dry-cleaning ticket, a locker, a laundry slip).
2. Card: contract ref (HO-0100 to HO-0503), client as presented, one-line summary, 2-4 dossier lines (each at most 60 characters), fee, bonus conditions (the stars as money).
3. Briefing (Lantern, 2-4 lines), ends with "Count the exits."
4. In the level: notes, documents and terminals (route hints and story at once), Lantern's radio lines (3-5 per level, on triggers: first read, near a target, idle 30 s, caught twice in one spot; never during a chase), guard chatter and overheard exchanges.
5. Debrief (Lantern, 1-3 lines; variants by run facts: lethal, witness, spotted, rewound).
6. The receipt: the Office's payment slip; its own take is on a carbon the player turns over, with Tally's pencil line. Ch1 amounts are multiples of the 4,800 stub (4,800, 9,600, 14,400, 19,200); Tally notices without concluding; chapter 4 is the proof.
7. A one-line play-style receipt: ghost ("Nothing to file."), non-lethal ("Everyone went home. The file notes it."), lethal ("The file is longer tonight."). The file is real: in chapter 5 its length builds the "saboteur".

## Documents (readable things)

Paper kinds: cheque stubs, keycard (someone drew a moustache on him), sticky note, whiteboard ("DAYS SINCE LAST AUDIT: 412", crossed out 413), phone message slip, crate label, door sign ("FIRE EXIT. DOOR ALARMED." In biro: it isn't.), evacuation plan, cleaning rota, guard memo, meeting whiteboard, terminal log ("BACKUP EXCLUDE: MGR-04 ... Approved: auto"), access log (Haskett swiped in at 02:14 while on leave), night rota, fuse box label ("Do not touch. Naturally."), breaker label. Each has a clue row that gets a marker swipe, and sometimes Tally's aside.

## Chatter

Four pools so far (ch1 night guards, ch1 server and vault, ch2 HR floor, ch2 switchboard), lines tagged by state (calm, suspicious, alert) and location. Mundane first (shift, coffee, chairs), fear only when the state says so. Clock: first line 8-12 s after an NPC comes within earshot, then every 15-25 s, up to 9 m; beyond 5 m captioned as muffled. Paired exchanges between named guards (Brannock and Kestle, Marrow and Pike) when both are calm and close.

## The director's story job

A one-line debrief remark from the run's facts (authored fallback, validated for tone and names, at most 60 characters). Later missions use it more (see levels/campaign-plan.md).

## 3D translation

- All text stays data; nothing changes for 3D except presentation.
- Readable documents become 3D props with a close-up reading view (the 2D "paper card" style can stay as the reading UI).
- Speech bubbles: third person can keep world-space bubbles; first person needs subtitles with a speaker name and direction.
- The receipt and dossier are 2D UI screens in either version.
- Voices stay wordless murmurs (owner rule), so no voice acting budget; 3D does raise the expectation of lip and gesture animation for talking NPCs (a cheap head-nod and hand-gesture set is enough).
