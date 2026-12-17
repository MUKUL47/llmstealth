# Inbox: design

## Open
- [2026-12-17] DETECTION.md: player run is now 44 (was 51), equal to guard chase.
- [2026-12-17] update DETECTION.md with round-1 numbers (sneak 26, footsteps walk 230 / sneak 154, motion table, loseTrackTicks 20, surfaces, touchOnly); add validator checks: walk radius < takedown reach, sneak radius x max surface < takedown reach, surfaces.byKind names known surfaces.
- [2026-12-16] from npc: numbers in spec.ts: investigate pace 12 u/t, first look 30 ticks, stop 3 tiles out and look 50; notice lights/doors within 5 tiles; radio 12 tiles, meter floor 33%; civilian walk 20 run 40, flee 30 s, shaken 20 s; operator confirm 3 s; drone speed 28 takes off on alert. Gaps: guards react to a takedown only through the body; civilians have no phone fallback.
- [2026-12-16] from world-rules: open calls: unpowered keycard readers fail open or shut? alarm defaults 3 spots -> alert, 2 raises -> lockdown, alert 60 s, lockdown 120 s; hidden body stays down for good.
- [2026-12-16] from combat: numbers in CombatConfig: reach 320, cones ±60°, subdue noise 20/384, kill 30/512, pistol lethal range 3072 noise 100/3072, dart range 2048 KO 180 s noise 15/384, drag speed 12, KO default 1800 ticks; no struggle (front take-down refused).
- [2026-12-16] from levels: sanity-check patrol overlap in harbour-full north corridor (guard-north + guard-ring + guard-exec-post). Open question for owner pending: standing still in a lit cone at 3 tiles takes ~5-6 s (freeze as a tactic).
- [2026-12-16] from npc (C10): tunable GUARD_SPEC: walk 24 u/t, run 44 (player run 51), curious 3 s, investigate cap 30 s, search 20 s within 4 tiles, look-around 2 s, chase lose-track 5 s, detain 10 s, grace 1.5 s (0.5 s gap resets), catch reach 1.25 tiles, replan 5 ticks, door wait 2 s, turn 1 step per 2 ticks. Retune as needed.
- [2026-12-16] from senses (C09) resolved ambiguities to confirm or retune: running voids disguise at speed >31 (wants disguise.runSpeed); mood lights = flicker "screen"; no ambient light (all lamps off = full dark); after lose-track drain starts with no second hold; blown disguise emits disguise_blown not spot; inactive observer holds then drains; restricted-zone/drag/gadget do not void disguise yet.
- [2026-12-16] from story: harbour-4 cast traits: Brannock methodical, slow, distracted; Kestle veteran, still, sharp-eyed; Noor headphones, tired, witness (could hear less).
- [2026-12-16] owner: detection is never instant. A per-observer meter (arc) fills while the player is in its vision at a rate set by exposure (light, distance, cone centrality, moving/still/running, disguise) and drains when out of sight; full = spotted (existing 3-pip spot rule). Write the exposure formula with tunable numbers.
- [2026-12-16] orchestrator: a door closing on a character refuses to close (C08 rule); revisit only if it causes exploits.
- [2026-12-16] owner: light shortens sight range (range x (0.3 + 0.7 x light)); bands DARK<0.15 hidden, DIM<0.4, LIT; tall props block sight, low props only movement; no crouch. Write these into the C09 senses rules with tunable numbers.
- [2026-12-16] from tech: need sound damping values for wall edges, closed doors, open doors and windows (for C09 hearing).
- [2026-12-16] from tech: stealth knobs: visible.level 0..100, noisy.radius (units) and noisy.loudness 0..100. Pickup kinds: key, document, gadget, intel, outfit (outfit routes to wearable). Say if C09 needs more.
- [2026-12-16] from story: story assumes a staff-lanyard disguise questioned by a captain (c2-l2), scheduled operator check-in calls (c2-l3), a docked drone that sees nothing, and a receipt line by play style computed from run counters.
- [2026-12-16] owner: all recommended scoring options accepted (caught with grace 3/1.5/0 s, KO guards wake ~90 s unless hidden, one best-stars record + hard-clear badge, kills cost only bonuses, fees score only, drones). Keep it configurable.
- [2026-12-16] from tech: a placeable asset needs editor.palette.group; form fields come from editor.params.
- [2026-12-16] orchestrator: Star variants approved for C12. Whether contract fees buy gadgets or upgrades is with the owner; wait for the answer before the gadget slice depends on it.
- [2026-12-16] from story: Should contract fees matter in play (a shop for gadgets or upgrades)? (needs answer: yes, product choice; escalated to orchestrator)

## Done

## Parked
- [2026-12-17] PARKED (owner idea, way later, after the director works in game): guard dialogue. Player picks 1 of 3-4 predefined lines (built from found intel). The LLM input is the play state (bodies, suspicion, alarms, what the guard knows, lies already told, shared by radio) plus the chosen line. Rules decide pass/fail with a visible reason; the LLM writes or picks the guard reply and keeps lie consistency across guards. Rare, high-stakes moments only (disguise doubted, caught out of bounds). Recorded for replay like the director.
- [2026-12-16] PARKED: making our own 3D props by script (Sculta https://github.com/wrong-nebula/sculta or headless Blender) for the ~27 assets with no free 3D match. Revisit only if a 3D phase starts.
- [2026-12-17] UNPARKED by owner, in progress: diagonal and curved walls (angled edges in collision, sight, lightmap, render, map schema) for trapezoid/oval/angled rooms.
