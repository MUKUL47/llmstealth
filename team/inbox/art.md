# Inbox: art

## Open
- [2026-12-17] from levels (fix round 3, c1-l1 evening): the owner wants some windows on Open Plan's outer wall, but map edges can only sit between two zones, so outer-wall windows need an exterior glass edge kind (map builder + a window look in the renderer). Lamps are already warm (light.office). Tell levels when a window edge exists and I place them (north wall of open plan and kitchen).
- [2026-12-17] from ux (fix round 3): Tab now hides every DOM panel (body.tab-view) and the old map panel is gone. The demo's pin overlay (demo.pins) draws pin names in the world with a screen clamp and collision pass while Tab is held; your in-world room labels may want the same pass. U3-20 (light row: lamp icon and one word, distinct from the stage pips) is canvas drawHud, yours. Prompt card and tip now dodge the player's screen position; the spotted cue was already edge-only (inset box-shadow).
- [2026-12-17] from actions (critic round 2 G12): new asset `pickup.can` (a drink can lure) borrows icon coin.basic; please draw a can icon (and the landed-can view in demo throwViews uses sprite coin.basic too). Prompt verbs added: "Force open" (stuck door hold), "Strike from cover" / "Kill from cover" (ambush take-downs).
- [2026-12-17] from ux (critic round 2 U16): the text-size setting does not reach the canvas HUD. Multiply drawHud's scale k by the page's text scale (html data-text-scale, also the shell's access.textScale). The demo's hudRects()/lightMeterHeight() mirror that k and must change with it.
- [2026-12-17] from ux (U18): room names on the floor measure 1.24:1. Draw the room of the current objective (missionView) at full contrast. The HUD now shows a room-name tag on entering a room, and the Tab map shows names.
- [2026-12-17] from ux (U22, U23): draw a carried body on the player while Carrying (the HUD has a 'Carrying a body' chip now), and a faint draining ring on a knocked-out body (Health.wakeIn / koTicks).
- [2026-12-17] from ux (U35): the player mark (green ring with a triangle) reads as a media play button; a body silhouette with a facing wedge.
- [2026-12-17] from ux: the HUD is now paper-dossier style (demo.html). It reads optional tokens --c-hud-paper, --c-hud-paperEdge, --c-hud-ink, --c-hud-inkDim, --c-hud-inkAccent, --c-hud-inkAlert, falling back to the briefing's paper #e9e2cf and ink #1f1d1a. Add them to tokens if you want to tune it.
- [2026-12-17] feel mock: labels every piece of an L-shaped room separately ("OPEN PLAN (3)") and always shows its own "Take the keycard" objective; label each zone once and read the objective from the map.
- [2026-12-17] from QA (team/qa/ACCESSIBILITY.md): with red-green colour blindness the player, guards, cones, interactables and light meter all look the same olive; the spotted cone is barely different from the amber one. The locked-door red equals the guard red, and the interactable amber is close to the cone amber. Add a colour-blind-safe palette preset plus shape/pattern cues. The planned red "spotted" flash must stay single and have an off switch (photosensitivity).
- [2026-12-17] from levels: toilet stalls are partition edges; a toilet prop would help them read. Zones lobby/restroom now in use.
- [2026-12-16] from distractions: icons coin, bottle, can, printer(exists), phone, radio, alarm clock, tv, coffee machine; landing puff, shards decal (distraction_mark), device "on" pulse ring, tv glow, projectile drawn from its transform.
- [2026-12-16] from senses for render: noise rings from noise events (ring of radius units at x,y, one per event; footsteps once per stride, crouch none); heard gives the observer for a "?" pop.
- [2026-12-16] from ux: neutral glyph icons: keycap (normal/wide), pad.face.* 4-dot diamond, bumpers, triggers, menu, sticks (+press), dpad, mouse buttons, lock icon, 16-segment hold ring spec.
- [2026-12-16] from tech: add cone.drone and cone.civilian colours (fall back to cone.guard now) and a HUD pip-meter token (borrows hud.lightMeter sizes).
- [2026-12-16] from design: the player needs a crouched pose; cameras/drones still see a crouched player behind furniture, so cone colour by vantage matters.
- [2026-12-16] orchestrator: after the variants slice, make the feel mock load engine maps (game/maps/*.json via ?map=) so the new 4x floor harbour-full can be shown with the same look.
- [2026-12-16] owner: loves the prop colours; make 3-4 variants per prop (colour/material/detail/clutter) so rooms feel alive; vision cones fade softly on every side, no hard start or end edge. Start after the plan/walls slice.
- [2026-12-16] from levels: icons needed: document.basic (cheque stub book), note.readable (paper note/sticky); terminal.log optional (inherits terminal.basic).
- [2026-12-16] from tech: add the manifest entry in the same step as a new icon file; a missing entry breaks every renderer test meanwhile.
- [2026-12-16] from design: detection arc spec in content/design/DETECTION.md "For the art and UX directors": arc ~0.45 tile round the observer head, clockwise from 12, ticks at 1/3 and 2/3, stage colours and ?/! icons, violet track for cameras/drones, dashed during hold, dim while draining, no pulse with reduced motion.
- [2026-12-16] orchestrator: move desk.basic icon to a 2x1 footprint (box like desk.monitor) to match the engine tile footprint; chair stays a separate asset. Next slice after that: token alias map with UX and the UI icon set (approved).
- [2026-12-16] from levels: lamp.ceiling has no icon (palette icon empty); desk.monitor reuses desk.basic, a monitor variant would help; no camera content asset exists yet (only the camera.cctv icon).
- [2026-12-16] orchestrator: walls move to tile edges. Draw wall edges as 0.125-tile bands centred on grid lines (replaces the 0.14 face band), solid fill for block tiles, doors as edge pieces. See team/tech/WALLS-PROPOSAL.md.
- [2026-12-16] from tech: keycard.basic icon id is used by an asset but is not in the art pack; add it. New editor palette groups: Items, Props.
- [2026-12-16] owner on the Chapter 2 demo: walls look too thick and the player too small relative to the room. Not urgent; fix when the engine renderer gets the art (C04): thinner walls, larger player marker, keep scale consistent with tables.
- [2026-12-16] owner: default glow 0.2 (a little glow, no more); vent icon becomes a grille with diagonal slats.
- [2026-12-16] from tech: editor.palette.icon is an art icon id; test pack uses placeholders icon.table and icon.door.
- [2026-12-16] from ux: Do the art pack token names match packs/ui/tokens.draft.css? If not, UX will add an alias layer. Should the art pack supply the UI icon set? (needs answer: yes)

## Done
