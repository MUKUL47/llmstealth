# Top 10 changes to make Ghost Ledger more fun

Game designer, 2026-12-16. Ranked by value for cost. Value = how much it adds to every mission and to replays; cost = new systems needed beyond what exists (actions, world-rules, senses, npc, combat, missions). Hearing (C09 slice) is a prerequisite for 1-4 and is not counted as their cost. Sources in `STUDY.md`.

| Rank | Change | System | Value | Cost | Borrowed from |
|---|---|---|---|---|---|
| 1 | Lure devices in the world | world-rules + npc | very high | M | Hitman radios and phones, Dishonored noise, Thief |
| 2 | Light switch and fuse box as lures | world-rules + npc | very high | S | Mark of the Ninja broken lights, Thief water arrows |
| 3 | Throwable pickups with a visible landing ring | actions + render | high | S | Hitman coin, Mark of the Ninja noisemaker preview |
| 4 | Overheard lines that carry intel (codes, routes) | npc chatter + missions | high | M | Hitman opportunities, Thief Eavesdropping |
| 5 | Seeded intel location (code, the right drawer) | missions + map schema | high | S | Thief Eavesdropping, Dishonored random target |
| 6 | Feats: 3 mission challenges beyond the stars | missions + UI | high | S | Mark of the Ninja seals, Hitman challenges |
| 7 | Social access zones with readable edges | senses (disguise) + map | high | M | Hitman space taxonomy, Dishonored party |
| 8 | Readable escalation: "next step" shown, extra patrol on alert | world-rules + UI | medium-high | S-M | Invisible Inc security level |
| 9 | Leads: optional guided paths found by overhearing | missions + UI | medium | M | Hitman opportunities |
| 10 | Unlockable start points and exits after a clear | missions + map | medium | S | Hitman mastery start locations |

## 1. Lure devices in the world (printer jam, desk phone, radio, timer, coffee machine, PA)

- **What:** office props that make noise on interact (now), on a timer (5/10/15 s) or from elsewhere (call a phone from a phone, send a print job from a terminal, chime the PA from a mic). A guard comes to stop it, then returns.
- **Why fun:** the guard moves because you planned it, not because you got seen. This is the core verb of the genre and the owner's stated priority.
- **System:** one `lure` asset kind with `kind, radius, duration, reset, maxUses, triggerFrom`; emits one `lure` event; NPC "go fix it" task (behaviour per the AI spike). Placement in `PATTERNS.md` section 6.
- **Cost:** M (new asset, action variants, NPC task). Printers and coolers already sit in harbour-full as props.

## 2. Light switch and fuse box as lures

- **What:** switching a room dark sends the nearest guard who sees the change to the switch; a pulled fuse sends a guard to the fuse box for 20-30 s. The dark room is the trap: wait beside the switch and take him down, or slip past while he walks.
- **Why fun:** turns the existing light rule (dark = 30% sight) into an active play, two plays per switch.
- **System:** switches and fuses exist; add the guard reaction and a `fixTicks`. 
- **Cost:** S.

## 3. Throwable pickups with a visible landing ring

- **What:** coins, paperclip boxes, mugs, staplers lying on desks; stacks of 2-3; aim shows the landing tile and the noise ring and highlights every guard who will hear it.
- **Why fun:** precise, readable control of a guard from a distance; fits our see-everything puzzle rule (Mark of the Ninja's preview).
- **System:** throw noise exists; add pickup stacks, per-item radius, the preview overlay.
- **Cost:** S.

## 4. Overheard lines that carry intel

- **What:** some chatter lines carry a fact: a door code, which manager signs in green, "the fuse in storage trips if you look at it". Hearing one adds it to the contract card.
- **Why fun:** listening becomes a tactic; reading a room pays off; the story is told through play.
- **System:** chatter pools exist; add an `intel` tag and a "heard" event when the player is within 4 tiles out of sight; repeat on a 30-60 s loop.
- **Cost:** M (needs hearing and a card update in the UI).

## 5. Seeded intel location

- **What:** the code note, the current file, the right cabinet sits in one of 3-5 candidate spots picked by the level seed. Clues point to it.
- **Why fun:** the same map plays differently; speedrunners still must read.
- **System:** `candidates[]` on items and codes in the map; the mission plugin picks one with the seeded RNG. Deterministic, so replays and server verify still work.
- **Cost:** S.

## 6. Feats: 3 per mission

- **What:** mission-specific challenges shown on the results screen: "the printer did all the work" (only device lures), "leave by the roof", "never touch a light switch", "Marrow never left his post". Score only; stars stay as they are.
- **Why fun:** replay goals that teach each level's hidden tricks.
- **System:** counters from existing events + a small rule list per level in the level JSON.
- **Cost:** S.

## 7. Social access zones

- **What:** public, staff, restricted, private zones with visible edges (carpet, tape line, a door sign). An outfit or lanyard makes a zone safe until you act wrong.
- **Why fun:** the busiest room becomes the safest one; a whole new way to plan (chapters 2 and 4).
- **System:** disguise exists; add `zone.access` and the rule that the outfit fill depends on the zone.
- **Cost:** M.

## 8. Readable escalation

- **What:** alert brings one extra patrol from a stair or lift; the HUD always names the next step ("next: lockdown, doors seal"); a 3-5 s warning before lockdown.
- **Why fun:** being seen becomes a cost you can weigh, not a reload (Invisible Inc lesson); a known next step lets players gamble.
- **System:** alarm and lockdown exist; add reinforcement spawn and the HUD line.
- **Cost:** S-M.

## 9. Leads (optional guidance)

- **What:** overhearing certain conversations unlocks a lead: a short chain of steps (swap the drink, ring the balcony phone) the player can follow or ignore. Off on hard.
- **Why fun:** gives first-time players a story path through a big mission (chapter 4) without removing freedom.
- **System:** lead definitions in the level JSON (steps = existing objective types), a HUD list.
- **Cost:** M.

## 10. Start points and exits unlocked after a clear

- **What:** clearing a mission unlocks 1-2 more start points (service lift, roof) and shows the second exit on the briefing.
- **Why fun:** the second run starts in a new place, so the level feels new.
- **System:** `spawns[]` in the map with an unlock condition; local save keeps it.
- **Cost:** S.

## Also considered, not in the top 10

- Environmental accidents (falling rig, slippery floor): fun but needs physics-like rules and lethal tuning; only for chapter 4.
- Peeking under doors or through keyholes: we already show everything.
- Mid-level checkpoints: worth it only for chapter 5 lengths.
