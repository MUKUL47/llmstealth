# Lures and distractions

Source: `content/design/DISTRACTIONS.md`, `content/design/distractions.json`, `game/packages/distractions/src/` (config.ts, throw.ts, devices.ts, stimulus.ts), `game/packages/npc/src/stimulus.ts`. Owner rule (2026-12-16): distractions are a core system; each one is handled end to end (sound, sight cue, who reacts, how they investigate, how it is reset) through one event shape.

## One event shape

Every distraction emits, at the same point and tick, a `noise` (for hearing) and a `stimulus`: kind, position, floor, sound reach, sight cue (none, object, light, motion), priority (0..20), category (ambient, distraction, tamper, hostile), source entity, actor, reset verb, repeat count. A new distraction is one table row, not new NPC code.

## The table

| Kind | Sense | Heard | Sight cue | Priority | Category | Reset | Max response | Who reacts |
|---|---|---|---|---|---|---|---|---|
| coin lands | sound | 4 m | none | 4 | distraction | pick up 1.5 s | investigate | guards |
| can lands | sound | 5 m | none | 4 | distraction | pick up 1.5 s | investigate | all |
| bottle smashes | both | 7 m | object, 6 m, needs light | 4 | distraction | none (shards stay) | search | all |
| printer jam | sound | 3 m | none | 2 | ambient | fix 3 s | investigate | staff first |
| phone ring | sound | 5 m | none | 2 | ambient | answer 4 s | investigate | staff first |
| radio on | sound | 5 m | none | 3 | distraction | switch off 1 s | search | guards |
| alarm clock | sound | 6 m | none | 3 | distraction | switch off 1 s | search | all |
| TV on | both | 5 m | light, 6 m | 2 | ambient | switch off 1 s | investigate | all |
| coffee machine | sound | 3 m | none | 1 | ambient | switch off 1 s | glance | staff first |
| lights off | sight | 0 | light, 8 m | 3 | tamper | relight 1 s | search | all |
| power cut | both | 3 m | light, 8 m | 5 | tamper | relight 2 s | search | all |

- Guards = guard and captain; all = plus civilians; staff first = civilian, then guard, then captain.
- A distraction sends exactly 1 investigator (plus a holder for the "distraction" category); ambient and tamper send 1, no holder.
- Coin and can stimuli expire after 30 s, the bottle's after 60 s. Devices and lights last while on or out. Tamper is suspicious only within 60 s.
- A coin never starts a full search.
- Power cut: the fixer resets at the fuse box after 25 s; in Dead Hours only a guard within 3 m of the hall's middle answers the fuse box (Marrow at his log pause). A breaker can name its own fixer instead (B3: Pike), who walks to `checkFirst` first and works the box within 2 m (levels round 3).
- Post guards on a leash (levels round 3; Kestle 3 m) only leave for a device, a light lure or a fix errand; a coin or a glimpse makes them stare from the post.
- Switching lights on and restoring power are never distractions. Only the player's switching counts.

## Devices

States: idle, armed (delay), on, cooldown. Started by the trigger verb, stopped by the reset verb, by running out, or by losing power.

| Device | Trigger / reset | Delay | On for | Pulse | Power | Cooldown |
|---|---|---|---|---|---|---|
| printer | jam / fix | 0 | 30 s | 1 s | mains | 10 s |
| phone | ring / answer | 2 s | 20 s | 1.5 s | mains | 20 s |
| radio | tune / switch off | 0 | until reset | 2 s | battery | 5 s |
| alarm clock | set / switch off | 15 s | 20 s | 0.5 s | battery | 10 s |
| TV | switch on / off | 0 | until reset | 2 s | mains | 5 s |
| coffee machine | brew / switch off | 0 | 12 s | 1.5 s | mains | 30 s |

Placed today: printers (4 on the built maps). Phone, radio, alarm clock, TV and coffee machine exist as systems and sounds, not yet on a map.

## Abuse limits

Same actor and same kind within 60 s: each repeat loses 25% priority (20, 15, 10, 5). NPC-side wariness grows with repeats but never past the row's max response.

## Opportunities (critic round 2)

Light Hitman-style opportunities: one discoverable note per level that reveals a timing or a trick (Dead Hours: breaker B3 darkens the hall and UPS room for 30 s and Pike, its fixer, checks the electrical box first). Round 3 adds that an opportunity note pins its device (decided; not found in code at this sync).

## Planned: masks (bible round 3)

Wind, rain, plant noise, fireworks, steam and smoke are one system: a volume that hides sound, sight or both, for both sides, static or switched by the facility clock (E17, first in c3-l3; smoke is the carried mask). The noise maker (c3-l2) is a placed, timed lure.

## 3D translation

| 2D concept | 3D version |
|---|---|
| Sight cue "light" in 2D | Real light change in the room; the rule still uses the gameplay light grid. |
| Bottle shards decal | 3D shards mesh plus decal; needs-light rule stays. |
| Throw flat along the sight line | Physics arc with a preview; the landing rule (stop at walls and tall props) stays as logic. |
| Device icons with "lure" badge | 3D device models with an emissive state light (on, ringing) and a world-space prompt. |
| Ring drawn at the hearing reach | Optional ripple VFX or HUD noise indicator. |
