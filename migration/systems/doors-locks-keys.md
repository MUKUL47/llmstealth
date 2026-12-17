# Doors, locks and keys

Source: `game/packages/world-rules/src/doors.ts`, `rules.ts`, `facility.ts` (codelocks, portals), `game/packages/actions/src/interact.ts` (doorUse), `packs/art/STYLE.md` (door drawing), map schema v3 (`game/packages/schema/src/level.ts`). Rulings: DESIGN.md layer 1 doors, 2026-12-16 walls on edges, 2026-12-17 actions round 2, gameplay and levels round 3.

## Doors

- A door sits on a 1-tile gap in an edge wall: 0.875 m clear, leaf 0.95 m long, 0.125 m thick.
- States: open, closed, locked; a locked door can also be stuck (forceable in a 3 s hold, progress kept between bursts). A locked door that is not stuck and has no key in the level cannot be opened by the player (the prologue's side door, which only Kestle props open).
- A closed door blocks movement, sight and light, and muffles sound (1.5 m of hearing reach). An open leaf blocks light and sight like a short wall.
- Open and close take 0.3 s; noise: open 2.5 m, close 3 m.
- A door refuses to close on a character standing in it (`door_refused`).
- E at a door: with the key, unlock; else open or close. Peek moves to hold R when E is taken.
- Guards don't open doors by default; patrol doors start open. A calm guard who sees a normally closed door left open becomes wary (memory) and checks it.
- Lockdown closes and locks doors tagged `lockdown`.
- A door the player shuts on a chaser within 2.5 m holds him 1 s (gameplay round 3).
- A guard leaving his post can prop a door open (sidecar `props`, levels round 3).
- Night-locked doors (levels round 3): Dead Hours locks the ops room's north door and the server hall's east door at night, so the ops room is a dead-end vantage and the way in is never the way out.

## Locks and keys

- A lock names a key id (`key.manager`, `key.records`). A keycard pickup adds that key to the inventory. One card can open several doors (c1-l1: three records doors).
- Locked without the key: the handle rattles (`door_locked`), the prompt shows a greyed "Needs ..." row.
- Codelocks: a note or terminal teaches a code (`code_learned`); a portal accepts key or code.
- Lockpick (open a key-locked door without its key) is planned, issued in c1-l1.
- Exits: an exit can require an item (the objective) and refuse without it (`exit_denied`). Level hooks can disable an exit when an objective is done (Dead Hours' landing night-locks after the log is taken).

## Floors and portals

Stairs and lifts are portals between floors (`floor_changed`). The data has had floors from day one; multi-floor play (render, NPC paths across floors, vents) is planned for c2-l1.

## Windows and glass

Edge pieces can block movement only (window, glass), sight only (curtain), or both (wall). Glass lets guards see through (vantage points in Dead Hours; since round 3 the prologue lane's east wall is glass onto the manager's office). Windows on an outer wall need an exterior glass edge kind the map builder lacks (open art request for Open Plan's north wall).

## Angled and curved walls

Floors can hold angled segments and circular arcs (expanded to short segments). They block movement, sight, cover, light, fire and sound like grid walls. Rooms and zones are still rectangles.

## 3D translation

| 2D concept | 3D version |
|---|---|
| Edge walls 0.125 m on a 1 m grid | Modular wall kit on a 1 m grid (or the scaled grid, see movement-stances.md), wall height about 3 m. Thin walls read fine in 3D; real walls are 0.1 to 0.2 m. |
| Door swing drawn as a dashed arc | Animated hinged door. Physical swing must not push characters; keep the "refuses to close" rule. |
| Door state by icon (round 3: locked doors carry a padlock) | Door model states: open, closed, locked (reader light red/green), stuck, propped (wedge). Keycard reader with an LED. |
| Glass edge | Glass panels with frames; visible in 3D, so vantage points work naturally. |
| Arcs as segments | Curved wall modules (radius 1 to 2 m) or CSG. |
| Stairs as a portal icon | Real stair flights and landings, lift cars with doors. This is a big jump in asset count and level geometry (see asset-inventory.md). |
