# Actions (interact, peek, force, takedowns, drag, throw, hide, shoot)

Source: `game/packages/actions/src/` (interact.ts, peek.ts, force.ts, config.ts), `game/packages/combat/src/` (actions.ts, body.ts, config.ts), `game/packages/world-rules/src/rules.ts`, `packs/ui/data/verbs.json`, `packs/ui/PROMPTS.md`. Rulings: DESIGN.md 2026-12-17 (fix round 1, actions round 2, owner critic-round-1 calls 2, 7).

## Interact

- Target choice: interactables within reach (about 1.25 m, per asset) inside a +-60 deg front cone win; else a +-100 deg wide cone; else the nearest. Standing within 0.5 m always counts whatever the facing; a door's middle within 0.75 m counts as under you.
- Every interact command names its target, so E does exactly what the prompt card shows.
- Default use takes 0.3 s; the world applies the result one tick later. Uses are interruptible.
- Verbs (from verbs.json): open, close, unlock, peek, take, read, toggle lights, cut/restore power, jam/fix, ring/answer, hide, leave, subdue, kill, drag, drop, stow, throw, shoot, force.

## Peek (owner call, 2026-12-17)

Hold at a closed door (hold R when E is taken by open/unlock): for 2 s the player sees guards, cones and light behind the door. Ends early if the player moves or acts. Plays a soft hinge creak. The prologue teaches it first ("Listen first. Then look.").

## Force a stuck door

A stuck door (locked, marked stuck) opens on a 3 s hold without its key, with a scrape heard 5 m.

## Takedowns

| Mode | Where the attacker must be | Hold time | Noise |
|---|---|---|---|
| From behind | Within 1.25 m, target in the attacker's +-60 deg front, attacker in the target's back arc (+-60 deg while the target sees the attacker; the whole back half while unseen) | subdue 1.5 s, kill 2.5 s | subdue 1.5 m lvl 20; kill 2 m lvl 30 |
| From a hiding spot | Target within 1.25 m of the container; facing ignored | subdue 0.6 s, kill 1 s | same |
| From a doorway | Attacker within 0.875 m of an open door's middle, target within 1.5 m of it, target not facing or seeing the attacker | subdue 0.6 s, kill 1 s | same |

- Grab: once started, the target is held from the first tick, cannot turn or keep its routine; only another observer seeing the attacker breaks it.
- Subdue (non-lethal) is a hold on interact; kill is a hold on R with a red bar.
- KO lasts 90 s; the body wakes and searches unless hidden.

## Bodies

| Action | Time | Notes |
|---|---|---|
| Pick up to drag | 0.5 s | reach 1.25 m, front +-60 deg |
| Drop on floor | 0.3 s | noise 1 m, level 10 |
| Stow in a container | 1 s | silent |
| Drag speed | 0.94 m/s | any gait |

Disguise from a body (take the uniform) existed in the prototype and is planned from chapter 2 (lanyard as a social pass in c2-l2), not in the demo.

## Throw

Coin, can, bottle. 0.3 s wind-up (aim can move). Range: coin 8 m, can 7 m, bottle 6 m. Flight follows the sight line (walls, doors and tall props stop it; low props and people don't), 0.05 s per metre (0.2 to 0.6 s). Landing makes noise and a stimulus (see lures-distractions.md). Coins and cans become pickups again unless a guard pocketed them; a bottle breaks into permanent shards.

## Hide

Hiding containers (lockers, cabinets): enter and leave with E; inside, the player is parked and invisible unless an observer saw them enter. Inside, the mix muffles (lowpass) and a heartbeat plays when a guard is within 2 m. A takedown can be launched from inside.

## Shoot

| Weapon | Lethal | Range | Noise | Effect |
|---|---|---|---|---|
| pistol | yes | 12 m | 12 m, lvl 100 | kill |
| dart gun | no | 8 m | 1.5 m, lvl 15 | KO 180 s |

Needs the item and ammo. Planned gadgets: lockpick, knockout, sleep dart, taser, smoke, EMP, door camera, noise maker, radio jammer, silenced pistol, melee, loud gun (see levels/campaign-plan.md).

## 3D translation

| 2D concept | 3D version |
|---|---|
| Front cone for interact | First person: crosshair raycast plus a small radius. Third person: facing cone as now, plus a highlight. |
| Peek as a 2 s reveal of what is behind a door | Physical: crack the door open and look through the gap (camera moves to the gap), or keep a 2 s "listen and look" reveal through the door. First person makes peek natural (lean or crack open). |
| Takedown arcs | Same rules; need paired attacker/victim animations with a snap-to-position (sync point). Three modes = three paired sets. |
| Drag at 0.94 m/s | Drag or shoulder-carry animation; carried bodies need a ragdoll or a fixed carry pose. |
| Throw along the sight line, flat | Real arc (parabola) with a trajectory preview; landing point rules stay. |
| Hide = parked, invisible | First person: view through locker slats. Third person: camera inside or close behind the locker. |
| Shoot by facing | Aim with crosshair; hit test by raycast. |
