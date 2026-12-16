# Distractions (v2, plugin `distractions.basic`)

Owner rule (2026-12-16): distractions are a core system. Every distraction is carried end to end: a sound for hearing, a stimulus for NPC reactions, who reacts, how it is put right. Every one goes through the same core `stimulus` event, and every kind is one row of one table, so NPCs react through one path and a new distraction is a data row, not new NPC code.

Numbers live in `distractions.json`:
- `engine` holds the engine's defaults; a test keeps it equal to the code.
- `engine.stimuli` is the StimulusDef table in the AI proposal's shape (team/design/ai-spike/PROPOSAL.md 6.1); npc routes from it by `kind`.
- `design` holds the icon, reaction, reset and placement per stimulus.

`node validate-distractions.mjs --print` checks the data and prints it in tiles and seconds.

Units: distances in units (256 per tile), time in ticks (20 per second), priority 0..20 (higher wins, equal = newest), loudness 0..100.

## The one event: core `stimulus` (STIMULUS_DECL v1)

Every distraction emits, from the same point and on the same tick:

- `noise` `{x, y, level, radius, source, actor, floor, tick}` for hearing. `source` is the stimulus id. Skipped when soundRadius is 0.
- `stimulus` `{kind, x, y, floor, soundRadius, sightCue, priority, category, source, actor?, resetAction?, repeat?}`.
  - `kind`: the StimulusDef id: coin_land, can_land, bottle_smash, printer_jam, phone_ring, radio_on, alarm_clock_ring, tv_on, coffee_brew, lights_off, power_cut.
  - `sightCue`: none | object | light | motion. The range and the needs-light rule are in the table (`sightRange`, `needsLight`).
  - `priority`: the row's priority, already lowered for repeats (see Abuse).
  - `source`: the entity to go to: a landed coin or can, the shards, the device, the switch or the fuse box. It is 0 when nothing is left.
  - `resetAction`: the row's `reset.action`, left out when "none". An NPC sends it back as `npc_use {npc, target: source, verb: resetAction}`.
  - `repeat`: earlier tricks of the same kind by the same actor inside the abuse window.

Who reacts (`attracts`, `responders`), how they approach, reset hold ticks, ttl, recency, dedupe, strike weight, the response cap (`maxResponse`) and barks are table fields, never in the payload.

## The table

| kind | sense | heard | sight cue | prio | category | approach | reset | strike | max response | attracts |
|---|---|---|---|---|---|---|---|---|---|---|
| coin_land | sound | 4 t | none | 4 | distraction | touch | pickup 1.5 s | 1 | **investigate** | guards |
| can_land | sound | 5 t | none | 4 | distraction | touch | pickup 1.5 s | 1 | investigate | all |
| bottle_smash | both | 7 t | object 6 t, needs light | 4 | distraction | los | none | 2 | search | all |
| printer_jam | sound | 3 t | none | 2 | ambient | touch | fix 3 s | 1 | investigate | staff first |
| phone_ring | sound | 5 t | none | 2 | ambient | touch | answer 4 s | 1 | investigate | staff first |
| radio_on | sound | 5 t | none | 3 | distraction | touch | switch_off 1 s | 1 | search | guards |
| alarm_clock_ring | sound | 6 t | none | 3 | distraction | touch | switch_off 1 s | 1 | search | all |
| tv_on | both | 5 t | light 6 t | 2 | ambient | touch | switch_off 1 s | 1 | investigate | all |
| coffee_brew | sound | 3 t | none | 1 | ambient | touch | switch_off 1 s | 0 | glance | staff first |
| lights_off | sight | 0 | light 8 t | 3 | tamper | touch | relight 1 s | 1 | search | all |
| power_cut | both | 3 t | light 8 t | 5 | tamper | touch | relight 2 s | 2 | search | all |

- Guards means guard and captain. All means guard, captain and civilian. Staff first means civilian, then guard, then captain: an ordered preference for who investigates.
- Responders follow the proposal's category defaults: a distraction sends 1 investigator plus a holder; ambient and tamper send 1 with no holder.
- Coin and can stimuli expire after 30 s (ttl 600), the bottle's after 60 s (ttl 1200). Device and lights stimuli last while the device is on or the lights are out.
- Tamper rows have a recency of 60 s.

**Rule (orchestrator): a coin never leads to a full search.** `coin_land.maxResponse` is investigate. The validator and a test enforce it, and npc caps its escalation by `maxResponse` whatever doubt or heat say.

Other validator rules:
- A distraction sends exactly 1 investigator.
- A breaking item is heard further than every reusable one and strikes harder.
- A reusable item is reset by pickup.
- A device's reset verb is its stimulus's `reset.action`.
- A device stimulus has ttl 0.
- Tamper rows need a recency, and only tamper rows have one.
- Nothing here is hostile.
- `maxResponse` must be glance, investigate or search.

## Throwables

Inventory items `coin`, `can` and `bottle`. The `throw` action takes `{x, y, item?}`:

1. A 6-tick wind-up (interruptible). A new aim during the wind-up moves the target.
2. The aim is clamped to the item's range: coin 8 tiles, can 7, bottle 6.
3. The flight follows the sight ray: walls, closed doors and tall props stop it; low props and people do not. A blocked throw lands 32 units inside the last open tile.
4. The landing point is fixed at release. Flight takes 1 tick per tile, 4 to 12 ticks.
5. Landing emits `landed`, then noise and stimulus.
   - A coin or can becomes a `pickup` (kind gadget, verb `take`). The player picks it up through world-rules' normal pickup path. An NPC's `npc_use` with verb `pickup` pockets it (`item_pocketed`).
   - A bottle breaks into a permanent `distraction_mark {kind: shards}`, which is the stimulus source. It can never be picked up.

## Devices

A device is a `device {kind}` component on a map entity, plus an `interactable` with its trigger verb. Powered kinds also get a `circuit`.

- States: idle → armed (delay) → on → cooldown → idle.
- Started by a finished `interact` with the trigger verb (or the alias `trigger`).
- Stopped by `interact` or `npc_use` with the reset verb (or the alias `reset`), by its duration running out, or by losing power.
- While on, it emits a noise and a stimulus on the first tick and then every pulse.

| Device | Trigger / reset | Delay | On for | Pulse | Power | Cooldown |
|---|---|---|---|---|---|---|
| printer | jam / fix | 0 | 30 s | 1 s | yes | 10 s |
| phone | ring / answer | 2 s | 20 s | 1.5 s | yes | 20 s |
| radio | tune / switch_off | 0 | until reset | 2 s | battery | 5 s |
| alarm clock | set / switch_off | 15 s | 20 s | 0.5 s | battery | 10 s |
| tv | switch_on / switch_off | 0 | until reset | 2 s | yes | 5 s |
| coffee machine | brew / switch_off | 0 | 12 s | 1.5 s | yes | 30 s |

## Lights and power

- A `lights_switched` event (off) emits `lights_off` at the middle of the group's lights. The source is the switch.
- A `power_cut` event emits `power_cut` at the middle of the circuit's lights. The source is the fuse box, and every powered device on the circuit stops.
- Switching on and power restored are never distractions.
- Only switches by roles in `lights.byRoles` (player) count.
- The reset action is `relight` for both. world-rules or npc maps it to the switch's or fuse box's own verb.

## Abuse limits

The key is actor plus stimulus kind. Each trick inside 60 s of the previous one with the same key adds one repeat. Priority keeps `max(floor, 1000 - 250 × repeat)` permille, so priority 20 goes 20, 15, 10, 5. The count lives in the world state (`trick_log`) and is carried as `repeat`. NPC-side wariness (per-guard doubt, per-room heat, double strike for same-kind repeats) is npc's job (proposal 6.3), capped by each row's `maxResponse`.

## Not in v1

- Throwing at a person (stun).
- Arcs drawn in flight.
- A sight cue for the item in flight (`motion`).
- Sound occlusion (hearing's job).
- Distractions on other floors than the actor's.
