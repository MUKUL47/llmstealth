# World bible: Ghost Ledger (third draft: soul pass, names locked)

## Setting
Near future, one harbour city. Power, water and data run through a few private contractors. Offices look ordinary on top and are not underneath. Nothing is fantasy: keycards, lifts, vents, drones, a bad coffee machine in every building.

## The agency: {agency}
A private bureau that sells "discreet retrieval and risk work" to clients who cannot use lawyers or police. It has no sign on the door, a licence for something dull (document storage) and a very good accountant. It never sends an operative to a place; it sends a **contract**.

Locked: **Halyard Office** (token `{agency}`, one-line rename). A halyard raises the sail: the Office lifts a job and leaves no mark on the water.

Rules of the agency, as the operative knows them:
- Operatives are freelancers with a callsign. They are paid per contract, never salaried, never named in writing.
- Every job is a numbered contract with one client, one objective and a fee. The Office does not discuss why.
- Cleanliness is paid for. Bonuses reward being unseen and leaving nobody hurt. The Office says this is about "reputation". It is also cheaper.
- Operatives do not meet each other. The only voice is the contract officer.

### How a contract arrives
1. A **dossier card** lands in the operative's drop (a locker, a laundry ticket, a delivery slot; the delivery changes each chapter, one line of flavour).
2. The card shows: contract ref (`HO-0101`), client as the Office presents it, one-line summary, 2 to 4 dossier lines, the fee and the bonus conditions.
3. The handler adds **intel notes** by voice or margin note. More intel is found in the level (items, memos, logs) and is added to the card on completion.
4. In the level the briefing (2 to 4 lines) is the handler's last word. The debrief (1 to 3 lines) is the handler's receipt.
5. Payment arrives after the debrief. The bonus lines on the card are the star conditions in plain money terms (see CONTRACT format).

## The player operative: Tally (kept)
Callsign **Tally**, a former auditor. Patient, dry, counts exits before coffee. Kept because the story hinges on it: Tally reads receipts and fee statements, so Tally is the one who can notice that the money does not add up (chapters 1 and 4), and the Office picked an ex-auditor for a reason (chapter 5). No voice, no backstory on screen; one dry line per card at most. Real name never given.

## The handler: Lantern (promoted to contract officer)
Was an unseen broker; now **Lantern is the Office's contract officer**, the single voice that issues every contract. Decision rationale: one voice at the agency end gives the player someone to trust and then re-read. Lantern is calm, evasive about reasons ("The client did not say, and I did not ask") and never lies in the cards; Lantern omits. The omissions are the clues. Lantern recruited Tally personally. In chapter 5 Lantern's own reason comes out: Lantern chose an auditor on purpose.

## The client side
Clients are named per contract and are cut-outs; in the end all of them lead back to the Office.

- **The company** (the target in chapters 1 to 4). Facilities, logistics and "grid forecasting" for the city. Respectable, polite, hiding a second set of books. Token `{company}`, locked name **Tidewell Group** (token `{company}` = Tidewell; tide plus well, a harbour utility that sounds like it cares; trademark check C22).
- **Pellam & Strand**: an audit consultancy, trusted by nobody. Client of chapter 1 ("acting for minority shareholders").
- **Ostrel Freight**: a rival carrier that profits when forecasts go wrong. Client of chapters 2 and 3 (as presented).
- **Tern Works**: a shell firm that receives hidden payments. The thread through the whole campaign.
- **Ansel Veyne**: the company's compliance chief, the man who signs the orders. Chapter 4.
- **Odile Fenn**: designer of the grid machine, held at the relay station. Chapters 4 and 5.

## Tone
- Grounded and dry. Understatement over jokes. A joke is one line, never two.
- Bureaucratic calm: the Office writes like an invoice. Threat is a polite follow-up.
- Cards: briefing 2 to 4 lines, each at most 60 characters. Debrief 1 to 3 lines. Item notes one line.
- Guard chatter is mundane first (shift, coffee, chairs), fear only when the guard state says so.
- Violence is allowed by the game and priced into the contract; the text never glamorises it. Ghost and non-lethal runs get a nod (the bonus line), kills get silence. No cruelty for laughs, no gore, no moralising at the player.
- Original: no names, organisations, plots or catchphrases from existing games, films or books; no imitation of any known agency, handler or codename scheme. Check new names against this file.
- Text is data: every player-visible string sits in a JSON file and uses `{placeholders}`.

## The arc: 5 chapters, 16 contracts (chapter 5 has 4)

| Ch | Title | The task | Player thinks | Twist at the end | Reframes next chapter |
|---|---|---|---|---|---|
| 1 | Night Shift | Take the off-book records from the Harbour Street office for Pellam & Strand | Routine corporate retrieval for an auditor | The ledger's biggest payer into Tern Works is the client, Pellam & Strand | The client is not clean. Tally keeps the job but reads every dossier as a lie to check |
| 2 | Glass Tower | Get into headquarters and learn who signs for Tern Works (client now Ostrel Freight) | Hunt for one corrupt executive | The signature belongs to no person: it is a machine account of the grid system under the tower | Not a fraud hunt any more. The money pays for a physical thing |
| 3 | Deep Grid | Sabotage the machine's cooling and take its logs | Stop a company machine that fakes forecasts | The machine does not forecast cuts, it schedules them, and every cut is bought on an order sheet | Someone is buying blackouts. Find who signs the orders |
| 4 | Gala Night | Get the order signer, Veyne, alone at the gala, ideally alive | Take down the villain | Veyne signs under duress and wants it stopped. The buyer account on his sheets pays Tally's own fee: Tern Works | Tally's fees came from the buyer. The Office is at least a conduit; the designer held at the relay may say more |
| 5 | Last Signal | Free designer Fenn, take the master key, put the proof on air | Finish the job, clear the company | The Office owns Tern Works. It sells the blackouts, then sells the cleanup, and the contracts built a file that names Tally as the saboteur. Lantern picked an auditor on purpose, to be the one who would notice | Final choice (see open questions) |

### Chapter 1: Night Shift
- Task: three retrievals at Harbour Street (drive, access log, ledger) for Pellam & Strand.
- Thinks: a shareholders' audit that needs paper the company will not hand over.
- Twist: ledger lines show payments to Tern Works routed from Pellam & Strand. The client hired Tally to fetch evidence against a firm it also feeds.
- Reframe: ch2 contracts come from a new client (Ostrel Freight). Tally accepts, and reads the dossier looking for who is lying.

### Chapter 2: Glass Tower
- Task: annex stairwell, HR floor, switchboard. Find who signs for Tern Works.
- Thinks: a named executive will turn up.
- Twist: the authorising signature is a service account of "grid forecasting". No human signs.
- Reframe: ch3 is about a place, not a person. The money feeds the facility below the tower.

### Chapter 3: Deep Grid
- Task: cameras, control room, coolant plant: wreck cooling, take the logs.
- Thinks: the machine is a fraud engine that fakes forecasts.
- Twist: it schedules outages. An order sheet lists buyers by account number and the next cut: the harbour hospital district.
- Reframe: ch4 targets the human who signs the order sheets: Ansel Veyne, guest of honour at the gala.

### Chapter 4: Gala Night
- Task: guest list, schedule, encore. Reach Veyne, take him alone, ideally alive.
- Shape (mission bible, 2026-12-17): swap his place card, tail him and overhear three talks, then lure him to the cellar, hear him out and put him back before he is missed. Killing him stays possible, never required.
- Thinks: Veyne is the villain.
- Twist: Veyne is a compliance chief forced to sign. He shows the buyer account. Tally checks it against a fee statement: the buyer pays the Office's fees, and Tally's.
- Reframe: ch5 is no longer for the client. It is to learn what the Office is, through Fenn.

### Chapter 5: Last Signal
- Task: perimeter, cell block, Harbour Street by day, broadcast tower. Free Fenn, take the key, transmit.
- Shape (mission bible, 2026-12-17): Cell Block opens with Tally already in a cell, kit stripped: the Office tipped off the station. Lantern's card leaves this out and never lies. The three endings are three exits off the tower.
- Revisit (plan only, owner 2026-12-17; no build before chapter 4): c5-l3 "Day Rate" sends Tally back to Harbour Street at midday. The Office's own crew is "auditing" the chapter-1 break-ins, working down a list of Tally's traces. Working proposal for the story team: Fenn's master key sits in the Dead Hours rack with the violet light, so it was always Harbour Street. LEDGER.md decides who pays for the audit.
- The other operative (approved, story round 3): a second Office operative leaves traces from Open Plan on (the chips taped "NOT ours", a lock already picked, a dropped dry-cleaning ticket, a turned chair at the gala's table 9) and is Last Signal's hunter (c5-l4). Operatives never meet, so Tally only ever sees what they left.
- Thinks: confirm a rogue buyer inside the Office, expose it.
- Twist: the Office is not infiltrated; it is the buyer. Every contract was a cleanup of its partners' tracks, and the trail was arranged to end on Tally, the "saboteur" the city will be told about. Lantern's reason: Lantern chose Tally because an auditor would read the receipts, and has been leaving the omissions as clues.
- Ending choice: broadcast everything, including the Office; or trade the key to the Office for a clean name; or hand it to Veyne's compliance board. Owner decides.

## Locked names (2026-12-16)

- **Title: Ghost Ledger.** Reason: the ghost is the way you play, the ledger is what the story is about, and it fits a book that never balances.
- **Company: Tidewell Group.** Reason: harbour city, tide and well, warm name over a cold business; short enough for the `{company}` token. Needs a trademark check (C22).
- **Agency: Halyard Office** (kept, owner accepted).
- Rejected: Quiet Hours (generic), Off the Books (a phrase already everywhere), Meridian Hale, Vantry Group, Orrin & Pell, Sallow Dyne (all blander than Tidewell).

## Soul

- **Theme (one sentence):** A clean job is always paid for by someone who was never counted.
- **Tally wants** the books to balance: one honest total. **Tally fears** being a line item, a number someone else rounds, because once signed off a report without reading it (never told on screen; Tally's dry lines are the scar).
- **Lantern wants** someone to read the receipts and end it. **Lantern hides** that the Office reads every channel, so Lantern cannot say it; Lantern picked Tally because an auditor reads, and leaves out facts so Tally has to find them. Lantern never lies, so every omission is a door.
- **Motif: "Count the exits."** Lantern ends every briefing with it. It sounds like care in chapters 1 to 4 (and is Tally's own habit). In chapter 5 it changes: Lantern admits every exit was counted on purpose, the file's last page was written for Tally, and the three endings are the three exits the player now counts, with Lantern waiting at none of them. Never explain it earlier.
- **Playing style, quietly.** After every debrief the receipt line adds one short line by style, data in `strings/en.json` under `receipt.<chapter>.{ghost,nonLethal,lethal}`. Ghost: warm and a little proud. Non-lethal: "everyone went home". Lethal: flat, same tone as a ledger entry ("The file is longer tonight"), no praise, no scolding. The file is real: in chapter 5 its length is what the Office uses to build the saboteur. Same fee on every path; the text never moralises.


### Chapter 2 as written (HO-0201 to HO-0203, client Ostrel Freight)
- c2-l1 Stairwell: annex, 3 floors round one stair, photograph `photograph-slips` in place (nothing goes missing, so the money does not move); slips stamped by code SVC-GF-07, never signed.
- c2-l2 Dress Code: HR floor working late, plant `file-request` then `collect-printout`: the system prints the approver chain; it shows an approver with no desk, no photo, no leave record.
- c2-l3 Switchboard: switch floor and roof at dawn, eavesdrop `tap-approval-line`, `hear-approval`, optional `answer-check-in` as Merrin; the twist lands in the debrief: SVC-GF-07 is a service account of grid forecasting, and the signing happens beneath the tower.
- New cast: Ashby, Corwin, Vane (guards), Captain Rudd (checks lanyards), Dena Quill (badge desk, disguise source), Bell (night cleaner, witness), Merrin (switchboard operator), Skiff (roof survey drone; drones exist from chapter 2, chasers only from chapter 5).
