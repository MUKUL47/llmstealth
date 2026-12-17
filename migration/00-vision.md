# Vision

Source: DESIGN.md (product vision 2026-12-15, version 1 brief 2026-12-16, The idea, owner answers), `content/story/WORLD.md`, `team/missions/CAMPAIGN-BIBLE.md`.

## Pitch

**Ghost Ledger.** A stealth game where you are Tally, a freelance operative of a private agency, taking numbered contracts in a near-future harbour city. Each level is one contract in an ordinary-looking building at night: get in, take or do one thing, get out. Guards and staff react to what you change in the world, and the world stays changed. A later layer adds an LLM "director" that gives guards orders after big events (a body found, power cut), so reactions are unscripted but readable and never a dead end.

## Pillars

1. **Readable stealth.** Every rule is visible: a detection meter per guard that fills by light, distance, angle, motion and cover; honest noise; light you can read on a HUD meter. Nothing is instant; there is always a beat to react.
2. **The world remembers.** Doors left open, lights off, a missing coin make guards wary for the rest of the mission. An alarm escalates in tiers. A director picks orders from the situation.
3. **Light and sound are tools.** Switches, fuse boxes, coins, printers, phones. Every distraction has a sound, a sight cue, a responder and a reset.
4. **Ghost pays, violence is priced.** Non-lethal and unseen play score more; killing is allowed and never fails a level; the story notices without moralising.
5. **Every mission is unique.** Own hook, space, signature mechanic, structure, cast, opening and exit.
6. **Sound is a pillar.** Every mechanic ships with its sound and a visual cue (owner, 2026-12-17).

## Tone

Grounded, dry, bureaucratic calm. Late-night offices, patient and a little lonely, no menace until a guard turns. Original: no names, looks, levels or assets from other games.

## Player fantasy

The careful professional who reads the building like a ledger: watches the patrols, listens through doors, counts the exits, takes what the contract asks and leaves no trace. Later, the auditor who notices the numbers don't add up, and decides which exit to take at the end.

## Scope (version 1 brief)

A prologue plus 5 chapters: 3 levels each, and 4 in chapter 5 since the round 3 plan added the Harbour Street revisit (17 missions; about 1-2 hours originally, the plan is now richer). Keyboard and mouse plus gamepad. Easy, Normal, Hard. Stars per level, gadgets unlocked per chapter. No voice (wordless murmurs, text in bubbles and captions). Free in the browser was the brief; a paid release has been considered and stays possible. The LLM runs locally only, never in the cloud.

## What must survive the move to 3D

- The detection meter model (exposure factors, stages, hold and drain, reaction beat, touch-only catch).
- Light as a readable rule ("what looks lit counts as lit") and a light meter.
- Honest sound: what looks or sounds heard is heard; occlusion from gameplay data.
- Low cover hides a crouched player from ground eyes, not from cameras and drones.
- The escape window: spotted is not caught; break line of sight, hide, survive the search.
- Peek before you open; listen first, then look.
- Guard memory and the escalation tiers; the director as a planner on top of readable rules.
- Distractions as one data table with end-to-end handling.
- Determinism (seeded, replayable) if rewind and replays stay.
- The story, the contract card, the receipt and "Count the exits".
- Mission uniqueness rules and the level design method (golden path, 2+ routes, rhythm of tense and safe spaces, bots and a route-slack guardrail).
- Colour reserved for meaning, and interactables that stand out by shape and hue.
