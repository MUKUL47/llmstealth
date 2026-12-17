# The director (rules and LLM, orders)

Source: DESIGN.md (The idea, Layer 2 director, Chain-reaction brakes, Architecture decisions 1-8, Director in the engine 2026-12-17), `game/packages/director/src/` (triggers.ts, shortlist.ts, validate.ts, brakes.ts, backends.ts, remark.ts), `director/` (prototype server), `distill/` (tiny model).

## Idea

Classic stealth AI resets after each alarm. Here the world stays changed. Player actions create events; a filter passes the ones that matter to a "director"; the director orders specific NPCs from a fixed list of hard-coded actions; those actions create new events. Unpredictable but readable, never random, never a dead end.

The director is not a per-NPC brain and never runs frame by frame. Perception, movement and reflexes are hard rules every tick. The director picks one order per trigger.

## Pipeline

1. **Trigger** (one of 5): body found, guard missing, power out, door left open, disguise suspected.
2. **Brakes:** one call per cause, a shared 15 s cooldown, one call in flight, a queue of at most 3 pending triggers (ordered body_found > disguise_suspected > power_out > guard_missing > door_open), each kept 30 s, then dropped with a reason.
3. **Shortlist:** code builds at most 4 valid options for that trigger, best first; "everyone holds and radios" is always appended last.
4. **Backend picks one:** rules (fallback), mock, or an LLM (local only at runtime; the prototype used a small hosted model through a local server). Output: pick, one radio line, one-line reason.
5. **Validator:** shape (action exists, role allows it, target exists); preconditions (reachable, object usable); dry run on a world copy, then invariants (the player can still reach the objective and an exit; pacing holds; at most about 3 permanent changes per mission). Two failures or a 5 s timeout (15 s on the slow path) = the rules pick.
6. **Order runs:** posts last 60 s, holds 30 s, sweeps and searches until the room is covered, restores until fixed; 90 s cap. Only seeing the player or a new body interrupts, then the order resumes.
7. **What overrides an order (critic round 3):** the exit post (lockdown, or a spotted player carrying the objective) and a heard run step on a hard floor both pull the guard off a director order.

## Order kinds

| Order | What guards do |
|---|---|
| post_exit | One guard stands at the exit nearest the player's likely path |
| post_objective | One guard stands at the objective |
| pair_sweep | Two guards sweep toward a room |
| search | One guard searches the next room |
| restore | Fix lights or power |
| check_containers | Open hiding containers in a room |
| hold | Everyone holds and radios |

Per trigger, the preferred order list (body_found: pair_sweep, search, check_containers, restore, post_objective, post_exit; power_out: restore first; disguise_suspected: post_exit first).

Every order has a player counter (lock door: keycard or vent; extra guard: distraction; guard on body: bigger distraction elsewhere). No counter, not in the list.

## Story use

The director's first story job: one debrief line from the run's facts (authored fallback, validated, cached by level, seed and facts). Planned per mission: see `levels/campaign-plan.md` (writes a morning note, voices the operator over a PA, plans a VIP search, orders the c5-l3 cleanup crew's inspection from the real chapter-1 trace list, runs the final hunter). Story round 3 rules for the debrief: Lantern never states a finding; authored per-level remark tables win over the template; a template remark never shows on two debriefs running; a rewound or voided run never gets a "nobody saw you" line.

## Status

Installed in the play profile with the rules backend only. The LLM path was proven in the prototype (warm calls 1.35 to 3.6 s). A distilled tiny net (1,601 parameters, about 10 microseconds a decision) agrees with the LLM 74.7% on held-out data. Rule: no cloud LLM at runtime, ever.

## 3D translation

Fully engine-agnostic: it reads events and writes orders. 3D needs only presentation: radio line audio (wordless murmur plus caption, per the voice rule), and visible telegraphing of big changes (guards regrouping, doors locking).
