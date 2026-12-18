# Facility clock (E1)

Source: DESIGN.md "Records Vault (c1-l3), owner confirmed" and "Facility clock (E1) built" (2026-12-17); `team/missions/c1-l3-records-vault.md` section 3; `team/inbox/tech.md` (E1 done note); `game/packages/schema/src/clock.ts` (validateClock), `game/packages/world-rules/src/clock.ts` (wireClock), `game/packages/headless` (wireLevel), `game/packages/shell/src/clock-strip.ts`; `game/tools/maps/c1-l3.design.json` (the first clock); `game/docs/EVENTS.md` (`clock_step`, `clock_warn`); DESIGN.md "c1-l3 loud route and the ghost-time rule landed" (2026-12-18) and `team/handoff/speed-set-b-retune.md` §9.1 (the machine-step rule).

## What it is

One data-configured clock per level that moves the world on a schedule. It replaces six bespoke mission timers in the plan (mission plan round 3: engine needs dropped from 48 to 33). The level's design sidecar holds at most one `clock` block; levels without one are unchanged. First user: c1-l3 Records Vault. Planned reuses: c2-l3 (check-in cycle, dawn), c3-l3 (rises on noise), c4-l3 (missing-person timer), c5-l1 (lightning), c5-l2 (roll call every 120 s), c5-l4 (hold-out waves).

The lesson it teaches: the clock moves the people. The player reads a schedule (shown ahead on the HUD) and times moves around it.

## Data (sidecar `clock` block)

| Field | Meaning |
|---|---|
| `start` | facility time at tick 0, "HH:MM" |
| `ticksPerMinute` | sim ticks per facility minute (or `scale`; default 1200 = real time). c1-l3: 400, the owner's 3x (1 facility minute = 20 s) |
| `hud` | `show` (how many labelled steps the strip lists ahead), `warnSeconds` (default warning lead, real seconds) |
| `routeSets` | named sets mapping guard to route id (c1-l3: early, late, vault-open, cab) |
| `steps[]` | ordered list (below) |

Each step:

| Field | Meaning |
|---|---|
| `id` | unique; audio, art and story key on it, so ids stay stable |
| `at` or `on` | exactly one: a facility time "HH:MM[:SS]", or a trigger `{event, filters}` |
| `on.event` | one of `guard_missing` (filter `missing`), `alarm_raised` (filter `minTier`), `objective_done` (filter `objective`), `body_found`, `power_cut`, `interact` (filter `target`), `witness` (filter `observer`), `alarm_level` (filters `level`, `cause`: spots, npc or clock); entity filters match by map name |
| `delay` | facility time after the trigger ("HH:MM:SS") |
| `every` + `until` | repeat |
| `once` | default true for `on` steps |
| `do` | one action from the closed list below; `then[]` applies more in the same tick |
| `warnAt` / `warnSeconds` | emits `clock_warn` ahead of the step |
| `label` | strings key; a labelled step shows on the HUD strip before it fires, an unlabelled step stays hidden. The story validator fails if a label is missing from strings |
| `lights` | a circuit turned on with the step |
| `exchange` | `{id, at}`: a cued two-person chatter exchange played at a named place |
| `if` | `{fired: <step id>}` (or not fired): the step fires only while the condition holds; an unmet timed step skips that firing |
| `holdOnAlert` | **guard steps only**: the step waits while the facility is on alert or in lockdown and fires once it is calm again (critic round 4 G4-3: a supervisor a man short does not sign the vault open). Rejected at load on a machine step (below) |
| `options` (guard_post) | a list of spots; one is picked per run from the seed (c1-l3: Sable signs at one of 3) |
| `hurry` (guard_post) | the guard runs to the post |
| `spot` | `{x, y, face}` tile for `guard_post` and `spawn` |

Closed action list (the schema rejects anything else): `open`, `close`, `lock`, `unlock`, `enable`, `disable` (doors and exits); `swap_routes` (`set`, optional `guards`), `guard_post` (guard, spot, seconds, optional `options`, `hurry`); `check` (guard, `targets` such as cabinets, seconds: the guard walks there and opens them; the seconds count from the step, walk included); `spawn`, `remove`; `roll_call`, `raise_tier`; `light_ramp`, `cut_zone` (a fuse box `target`, optional `restore`), `light_pulse`; `cue` (audio only).

**Machine steps vs guard steps (owner call 2026-12-18, set in the schema, not per level):** `open`, `close`, `lock`, `unlock`, `enable`, `disable`, `spawn`, `remove`, `light_ramp`, `cut_zone` and `light_pulse` are machine steps. A time lock or a lamp timer fires on time whatever the alert: "alerts change guards, not the timer". `holdOnAlert` on a machine step is a load error. Guard steps (`guard_post`, `swap_routes`, `roll_call`, `check`, `cue`, `raise_tier`) may hold.

## Rules

- Runs on sim ticks: deterministic, same seed gives the same event log. Its state (next step, pending delayed triggers, fired `once` set) is a hashed component, so it survives rewind, checkpoints and saves.
- Doors, exits and lights the clock changes count as the guards' expected state: a guard does not treat a clock-opened door as tampering and close it.
- Guards never path through closed doors on routes, so a route set must be reachable; a step opens the door in its own `then` if needed.
- A `roll_call` step turns off the level's automatic radio check-ins; the clock owns the roll-call timing. The roll call itself is unchanged (call and answer, a missed answer at a downed guard's body, `guard_missing` after the grace; see npc-brain.md).
- `swap_routes` switches each named guard's active route through the NPC order port on the tick. A fuse box's fixer can swap with the set (`fixerBySet`, c1-l3: Lowell before the shift change, Teague after).
- **Clock hold rule:** only guard steps may wait out an alert (`holdOnAlert`); machine steps always fire on time. c1-l3: the vault opens at 04:00 through any alert, but Sable does not walk in to sign under an alert (his sign and sign-out steps hold). Tested in `facility-clock.test.ts` (the lock fires on time through an alert; the schema rejects `holdOnAlert` on open, unlock and light_pulse).
- **Seconds include the walk:** a `check` or `guard_post` step's seconds count from the step, so slower guards (set B halved guard walk) eat into the stay; c1-l3's passage check moved earlier and longer for that reason.
- A step whose main consequence is already in place fires with `skipped: true` (c1-l3: the 04:00 lock after the vault was opened early by the override console).
- The step that disables the van exit never fails the mission: a level can offer a second exit that a later step enables (escape objectives accept a list of targets).
- The override console (E5) is a hold on a console plus a step `on: {event: "interact", target: "console-vault"}`.
- Not possible yet (tech ask): an `on` trigger for a guard's state change (for example "the dock shutter drops when Lowell starts a chase").

## Presentation

- HUD: a time card at top centre (see ux.md): the facility time, then the next labelled steps with their times; a step inside its warning lead gets an accent underline and a pulsing time. It counts as one of the 4 HUD text groups, ranks after the alarm strip and before captions, and hides during the catch replay.
- Audio keys on step ids through a cue map (see audio.md): warning ticks, the vault dial, the shift buzzer, roll-call tones, van start, idle and pull-away, the gate chain, the dock shutter. Clock events carry no position, so audio places a sound at a named map entity (`atName`); a missing name plays flat.
- Art keys on step ids too (see art-direction.md): the vault dial fills during the warning, heavy doors swing or roll, lights strike on like tubes, the van idles and drives off.
- Story: cued chatter exchanges play only when their step fires, never on a chance meeting; the roll call plays a cued call-and-answer per guard and a "missed" exchange for a downed one.

## Events

`clock_step {clock, step, tick, label?, skipped?, exchange?, cue?}` and `clock_warn {clock, step, tick, inTicks, label?}` (see events-catalog.md).

## 3D translation

Engine-agnostic and data-only: carries over unchanged as long as the deterministic sim stays under the 3D view. In 3D the schedule needs in-world tells as well as the HUD card: a wall clock or watch glance, the vault dial as a real prop, PA or buzzer sounds placed in space, lights that visibly strike on, the van's engine and exhaust. A diegetic option is the guard checking his watch (Sable at 03:59:30). The HUD card stays useful in either view.
