# Inbox: levels

## Open
- [2026-12-17] c1-l2 now ghost 100% / normal 85% after the run retune (reckless 0%). Too easy for careful play; retune after the npc round lands.
- [2026-12-17] NEXT: F13 harbour-full own slice once the engine settles (captain and civ-kitchen still never see the player; reckless 20%, target under 10%). Re-soak c1-l2 after the speed retune.
- [2026-12-17] OWNER METHOD for all new levels (c1-l3, chapters 2-5): see DESIGN.md "Level design method": golden path, then alternate routes, then a rhythm of tense and safe spaces with vantage points, then guards one at a time, each crossing a path with a counter. After each guard run the solver and bot guardrail: at least 2 routes win with ±0.5 s timing slack. Stop at ghost 60-85%.
- [2026-12-17] NEXT (after integrator patrol fix): re-soak harbour-full with no map changes; if ghost < 60%: shorten guard-north east pause or end route at (40,11), cabinet at (46,12), shorten quiet route through meeting room 1. Edit only via game/tools/maps/harbour-full-gen.mjs.
- [2026-12-16] from mission study: harbour-full fails PATTERNS: only 1 exit (need >=2), no lure devices (printers/coolers are props), 3 light switches for 21 rooms, no fuse box, exec office single entry, keycard hint only on the card. Fix per team/design/mission-study/PATTERNS.md.
- [2026-12-16] from distractions: place coins/cans as pickup {item, kind gadget} + interactable take; devices as device {kind} + interactable [trigger, reset] + circuit on powered kinds; hints in distractions.json design block.
- [2026-12-16] from art: set harbour-full zones lobby -> kind lobby, restroom-a/b -> kind restroom (new tints); no camera/drone assets yet.
- [2026-12-16] orchestrator: rack overlap and door-manager-side were already settled in your previous slice (racks spaced; side door closed, unlocked). Next for you: readable.text overrides once tech adds the component.
- [2026-12-16] from art: the mock open plan is re-laid for 2x1 desks with separate chairs and 6 bins; harbour-4 needs the same spacing.
- [2026-12-16] from tech C04.L2: server racks at (21,7)/(21,8) overlap (icon 1.2 tall on a 1x1 footprint); door-manager-side closed vs open in mock (decide); partitions are 2-tile edges drawn 2.125 long; add chairs at desks and bins as in the updated mock.
- [2026-12-16] from art: desk.monitor has no chair; place chair.basic on its open side (+y).
- [2026-12-16] from tech: 1-tile doorways and corridors between edge walls leave 224 units clear (player needs 180, the r127 cap needs 254); keep big NPCs to 2-tile openings.
- [2026-12-16] from art: density tokens density.roomSide [5,14], corridorWidth 2, propEvery [2,3]; door gap 0.875 tile clear after wall-end extension.
- [2026-12-16] owner approved the feel target: rooms 5-14 tiles a side, corridors 2 wide, a solid prop every 2-3 tiles along walk lines, every room a dead-end pocket and a tall sight blocker, every crossing has an alternative route.
- [2026-12-16] orchestrator: walls move to tile edges. Plan rooms on grid lines with doors on edges; a 1-tile corridor leaves 224 of 256 units clear. test-map.json gets redrawn with edges in C01.L12.
- [2026-12-16] from tech: maps/test-map.json y=21 wall has a 5-tile gap (x 15-19) but door-office is a 1x1 solid at (17,21) with rot 90, so the player walks around the closed door and it draws vertical in a horizontal gap. Make the gap 1 tile or widen the door; check the door rotation convention.
- [2026-12-16] from tech: map entityRef values (e.g. lockable.opener) must name an id that exists in the same map, or spawn fails.
- [2026-12-16] from art: corridors min 1 tile; tables 2x1; walls drawn as thin face bands so 1-tile wall runs are fine.
- [2026-12-16] from tech: door.basic takes lockable.locked/kind/hint/key overrides; crate.small, keycard.basic, cabinet.hide placeable. Key id is pickup.item on the keycard and lockable.key on the door.
- [2026-12-16] from tech: guard.basic and civilian.basic can be placed. role.kind: player, guard, captain, civilian, vip, operator, drone. Overrides: traits.* (0..100), rank.value, faction.id. routine.route fails until the routine component exists (NPC chapter).
- [2026-12-16] from tech: player circle radius is 0.35 tile, so gaps need at least 0.7 tile; keep corridors at least 1 tile wide.
- [2026-12-16] from tech: map entities take `solid.active` overrides (not furniture.solid); table blocks movement only, sight passes. Rotation keeps the top-left anchor and swaps w/h (orchestrator decision; editor shows the rotated footprint preview).
- [2026-12-16] from tech: maps/test-map.json places door.basic, crate.small and guard.basic, which have art but no content assets; spawnMap refuses the map until they exist.
- [2026-12-16] from story: chapter 2 objectives. c2-l1: reach-archive (upper annex), escape (cargo lift), optional find-vent-plan (facilities office). c2-l2: reach-hr-records, escape (staff lift), optional borrow-lanyard (badge desk). c2-l3: reach-switch-room, read-line, escape (roof pad, drone with charging cradle), optional tap-lines x2. Characters per level in content/story/levels.
- [2026-12-16] from tech: editor block shape is in game/content/test-assets/*.json; doors use snap "edge"; abstract bases (placeable false) cannot be placed.
- [2026-12-16] from story: Chapter 1 contracts are HO-0101..HO-0103 in content/story/levels/c1-l1..c1-l3.json; objective ids take-drive, take-log, take-ledger, escape, find-chips, find-memo must match the level files you build. (needs answer: no)
- [2026-12-16] from tech: Map entities reference assets by id (door.basic, crate.small, guard.basic); assets are JSON with extends; overrides are flat "component.field" keys on flat field kinds only. See game/packages/schema/src/assets.ts. (needs answer: no)

## Done
