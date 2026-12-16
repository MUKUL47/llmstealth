# Visual references and graphics direction

Art director research, 2026-12-16. Purpose: give the owner a direction for the graphics (top-down now, isometric wish, later migration).

Originality rule: every game below is a reference for direction only (camera, technique, how readability is solved). We never copy names, characters, art, levels, palettes or a recognisable look of any specific game. Our look stays the approved feel target (`packs/art/feel/index.html`) and grows from our own tokens.

Scope (owner, widened): any top-down or near top-down game where the player moves around a map with patrolling enemies, cameras, walls, doors, furniture and hiding spots. Stealth games first, plus action, tactics, roguelite, heist, management and immersive-sim games with that map and enemy setup.

Facts marked (src) were checked against the linked page or an article found during this research. The rest is from general knowledge of the games and should be confirmed against the trailer before anyone leans on a detail.

## 1. Reference games

### Indoor rooms, stealth or heist

**Monaco: What's Yours Is Mine** (Pocketwatch Games, 2013, very small team of about 3). Straight top-down. Flat, blocky shapes with bright character colours. The level outside your line of sight turns into a monochrome floor plan, so you see the layout but not what moves in it. Guards show flashlight-style cones, and alert marks sit over their heads. Readability comes from the plan-versus-lit contrast: what you can see is in colour and what you only remember is grey. This is the closest existing answer to the owner's "top-down feels like cheating" problem. Source: https://store.steampowered.com/app/113020/

**Monaco 2** (Pocketwatch Games, 2025). The sequel moved to 3D, shown through a top-down camera with camera options, on procedurally generated levels (src). It shows that a flat top-down heist game can go 3D later and keep the same rules. Source: https://store.steampowered.com/app/1063030/ and https://en.wikipedia.org/wiki/Monaco_2

**Invisible, Inc.** (Klei, 2015, turn-based). 2D isometric, hand-drawn comic-book characters over tiled rooms. Walls sit on tile edges, with doors in wall slots (src), much like our map schema v3. Guard sight is shown as highlighted tiles. A hacking view drops the walls and turns the map into a coloured wireframe (src). Reviewers note that walls are hard to read in close rooms without rotating the view several times (src). That is the cost of isometric in one sentence. Source: https://store.steampowered.com/app/243970/

**Heat Signature** (Suspicious Developments, 2017, about 4 to 6 people (src)). Top-down, flat vector art, procedurally generated spaceship interiors (src). Guards patrol rooms, and their mental states (confused, panicking) can be checked in the pause view (src). The art direction is by the artist from Gunpoint (src). It shows that a tiny team can carry a flat top-down look for a whole game. Source: https://store.steampowered.com/app/268130/

**Volume** (Bithell Games, 2015, grew to about 15 people (src)). 3D low-poly, top-down tilted camera, untextured blocks with neon accents (src). The vision cones are exact, so there is no doubt whether a guard saw you (src). The design goal was to turn the classic small stealth radar into the whole screen (src). Cones darken where a guard's sight does not reach below a short wall (src), which matches our "low props block movement, not sight" rule shown in 3D. Source: https://store.steampowered.com/app/270210/ and https://en.wikipedia.org/wiki/Volume_(video_game)

**Intravenous / Intravenous 2** (Explosive Squat Games, 2021 / 2024-25). Top-down 2D, tagged Top-Down, Stealth, 2D (src). Dark, lamp-lit interiors with dynamic light. Guards have vision cones, walls, crates and smoke break line of sight, darkness lowers visibility, and an icon over the guard's head turns yellow when suspicious and red when alerted (src, guide). It is the closest match to our light rule (sight range scales with light). Source: https://www.destructoid.com/intravenous-2-the-stealthy-top-down-tactical-shooter-is-now-out/

**Party Hard** (Pinokl Games, 2015). Near top-down pixel art. Crowded rooms where witnesses, not cones, raise suspicion, plus police patrols. Readability comes from strong pixel silhouettes on busy floors. Source: https://store.steampowered.com/app/356570/

**Hitman GO** (Square Enix Montreal, 2014, turn-based). A tilted 3D board-game diorama: low-poly figures on nodes, with a guard's facing showing what it watches. It proves that a toy-like 3D look over grid data reads instantly. Source: https://en.wikipedia.org/wiki/Hitman_Go

**Metal Gear Solid** (Konami, 1998). Overhead tilted 3D camera, with a corner radar drawing enemy vision cones and an alert mark over the guard's head. It is the origin of the screen-wide cone idea that Volume scaled up. Reference for the idea only. Source: https://en.wikipedia.org/wiki/Metal_Gear_Solid_(1998_video_game)

### Open terrain, real-time tactics stealth

**Shadow Tactics: Blades of the Shogun** (Mimimi, 2016). 3D with a tilted, rotatable camera and painted-texture low-poly scenes. The vision cone is the core read (src):
- No cone means free.
- Dark green means crouch only.
- Bright green means detection.
- Dotted areas are bushes, where you are hidden while crawling.
- Cones have sharp edges with no gradient. A stripe pattern appears only on high ground or under cover, where the colours lose contrast.
- At night, cones are smaller and the dark zone larger.
- Detection build-up: yellow fills the green zone from the guard's eyes, and you are seen when it reaches you.
- Rendering: a depth texture from the guard's eye, then a vision mask, then a stencil pass.

This is the cleanest answer to the owner's "arc that fills, not instant" request. Source: https://store.steampowered.com/app/418240/ and https://www.gamedeveloper.com/design/game-design-deep-dive-dynamic-detection-in-i-shadow-tactics-i-

**Desperados III** (Mimimi, 2020, studio of about 30 to 40 (src)). Same engine family: 3D tilted camera, cones, detection fill, large open towns with building interiors. Source: https://store.steampowered.com/app/610370/

**Shadow Gambit: The Cursed Crew** (Mimimi, 2023). Same family, more saturated colour (src for release and genre). Source: https://store.steampowered.com/app/1545560/

**Commandos: Origins** (Claymore Game Studios / Kalypso, 2025). 3D with a classic isometric-like camera. The solid part of a cone means near-instant detection, and you can crawl through the striped part (src). Enemy sight shrinks at night (src). The patch notes list fence and occlusion bugs in the cones (src), which shows how fiddly cones over 3D props get. Source: https://store.steampowered.com/app/1479730/

**Sumerian Six** (Artificer / Devolver, 2024-25). Real-time tactics stealth in the same visual tradition, a small-studio take on the Mimimi look (src for genre). Source: https://store.steampowered.com/app/1429850/

### Wider: action, tactics, management, roguelite (same kind of map and enemies)

**Door Kickers 2** (KillHouse Games, small team). Top-down 3D rendered as flat plan, with fog of war from your units' line of sight. Furniture reads as simple dark silhouettes and enemies as bright dots. It is a strong reference for "plan plus line of sight" readability in rooms full of furniture. Source: https://store.steampowered.com/app/1239080/

**Frozen Synapse** (Mode 7, small team). Top-down vector "blueprint": glowing walls on a dark background, units as coloured markers, and sight lines drawn explicitly. It is close to our current near-black plan. Source: https://store.steampowered.com/app/98200/

**Hotline Miami** (Dennaton, 2 people). Top-down pixel, saturated neon floors, guards patrolling rooms with furniture and doors. Readability comes from colour-coded floors per room and huge contrast. Reference for how much colour a top-down room can take before it gets noisy. Source: https://store.steampowered.com/app/219150/

**Prison Architect** (Introversion, small team). Straight top-down, simple flat icons for furniture (beds, tables, toilets) and characters, with guards on patrol routes and rooms with doors. Every object has its own muted colour and stays readable at small size. This answers the owner's "assets are grey, no soul" note: flat icons can carry colour per object type without losing the plan feel. Source: https://store.steampowered.com/app/233450/

**RimWorld** (Ludeon, started as one person). Top-down, flat painted props with clear per-material colour (wood, steel, fabric), rooms built from walls on a grid, and a lighting overlay. It shows a big furniture vocabulary drawn simply. Source: https://store.steampowered.com/app/294100/

**The Escapists** (Mouldy Toof / Team17, started as one person). 3/4 top-down pixel art: walls have a visible front face, with guards on patrols and cameras in rooms full of desks, beds and hiding spots. Reference for the "wall faces" look without isometric. Source: https://store.steampowered.com/app/298630/

**Darkwood** (Acid Wizard, 3 people). Top-down, hand-painted, and the player's own field of view is a cone: everything outside it is dark and unseen. It is the strongest reference for "take information away" in top-down. Source: https://store.steampowered.com/app/274520/

**Shadowrun Returns** (Harebrained Schemes, 2013). 2D isometric hand-painted rooms with walls that fade when characters walk behind them. Reference for the cost of isometric painted art. Source: https://store.steampowered.com/app/234650/

**Ruiner** (Reikon Games, 2017). Isometric-angle 3D action in neon interiors, with enemies placed through rooms. Reference for a dark neon 3D tilted look. Source: https://store.steampowered.com/app/464060/

## 2. Four visual directions

### A. Flat plan with meaning-colour

Games: Monaco, Heat Signature, Frozen Synapse, Door Kickers 2, Prison Architect, RimWorld, Darkwood.

- **What it looks like:** a straight top-down view. Walls are solid bands, and props are simple flat shapes with a fill and an outline. Colour carries meaning, and light and line of sight are overlays on the plan.
- **Why it reads:** nothing hides behind anything. Cones and light are exact 2D shapes on the same plane as the floor, so what the player sees is what the sim computes. Line of sight can hide information without hiding geometry, as Monaco's grey remembered plan and Darkwood's dark outside the cone show.
- **Cost:** lowest. Every prop is a few Canvas2D paths from data, which our icon pack already is. New props are one file each.
- **Fit:** this is our approved look. The owner's "bland grey props" complaint is a palette choice, not a limit of the direction. Prison Architect and RimWorld show flat props with a muted colour per material or category that still read as a plan.

### B. 3/4 top-down with wall faces (sprite style)

Games: The Escapists, Party Hard, Hotline Miami, Intravenous.

- **What it looks like:** still top-down, but walls show a short front face and props are drawn slightly from the front. Often pixel art.
- **Why it reads:** you get some depth and character without rotating the grid. Movement, cones and collision stay on the flat grid.
- **Cost:** medium to high for us. It works best with drawn sprites, which a code-drawing team cannot mass-produce well. Pixel art also does not scale with zoom. A light version is cheap, though: draw only a short south face on walls and a darker front strip on props, in code.
- **Fit:** partial. The light version fits our flat plan. Full pixel sprites would replace it.

### C. Tilted 3D diorama, low-poly

Games: Volume, Hitman GO, Monaco 2, Door Kickers 2 (3D), Ruiner, and at the high end Shadow Tactics, Desperados III, Shadow Gambit, Commandos: Origins and Sumerian Six.

- **What it looks like:** a real 3D scene seen from a fixed tilted camera, usually orthographic at about 45 degrees. Walls are extruded from the plan, props are simple meshes, and cones are projected onto the floor.
- **Why it reads:** height becomes visible, so tall sight blockers versus low props are obvious at a glance, which Volume shows. Light and shadows come for free from the engine. The Mimimi games prove cones and detection fill read well this way.
- **Cost:** medium for us. We already have a three.js prototype (`prototype/game3d`) running the same sim with a 45-degree orthographic camera and CC0 kits. Walls and props can be extruded from data we already store: the edges, plus `body.box` plus a height tag (tall, low, flat).
- **Fit:** good as a later upgrade. It is the "isometric feel" the owner wants, without 2D isometric art.

### D. Classic 2D isometric, hand-painted

Games: Invisible, Inc., Shadowrun Returns, the old Commandos games.

- **What it looks like:** painted tiles and sprites on a diamond grid.
- **Why it reads:** it is beautiful when done well, but it needs wall cut-aways and rotation to stay readable. Invisible, Inc.'s reviewers still complained about reading walls.
- **Cost:** highest. Every asset is drawn in 2 to 4 facings, every character animation in 4 to 8 directions, and there are depth-sorting rules for every tall object.
- **Fit:** poor. It throws away the plan look, and the owner already found isometric "more confusing" in the 2026-12-15 mockups.

## 3. Isometric: real challenges and how games solved them

1. **Walls hide the player and guards.** This is solved with cut-aways (walls nearest the camera drop to stubs), wall fading in a radius around characters (Shadowrun Returns), silhouettes drawn through walls, a camera that rotates in 90-degree steps (Invisible, Inc., the Mimimi games, Commandos), and a "drop all walls" view (Invisible, Inc.'s hacking view). Each needs extra rules and extra art states.
2. **Vision cones on a skewed grid.** In 2D isometric a cone becomes a skewed wedge, and its edge against walls has to be clipped in plan space and then projected. In 3D the Mimimi games render a depth map from the guard's eye, then a mask, then a stencil pass. Commandos: Origins still shipped cone bugs around fences. Height (high ground, low walls) needs extra patterns, like Shadow Tactics' stripes.
3. **Depth sorting.** In 2D isometric, a character must draw above the floor it stands on but below a prop in front of it. Large props spanning several tiles break simple row sorting and must be split or sorted by footprint. In 3D the depth buffer solves this completely.
4. **Art per asset.** 2D isometric needs 2 to 4 facings per prop and 4 to 8 directions per character animation. In 3D one mesh covers every angle.
5. **Tall walls hiding the player.** This is the same as point 1. Tall cabinets and partitions, which our sight-blocking props are, also hide what is behind them from the camera, not only from guards. That mixes up "the guard can't see me" with "I can't see me". Top-down never has this problem.
6. **Input mapping.** In a diamond view, keyboard keys must map to screen directions, not grid directions. Our `game3d` prototype fixed this by locking the camera at exactly 45 degrees so screen WASD maps to the sim's 8 directions. A rotating camera makes key mapping relative to the camera.
7. **Click picking.** In 2D isometric you invert the projection and then resolve which tall object is on top. In 3D you raycast onto the floor plane, which is simple and already done in `game3d`.

Two cheaper alternatives give depth without full isometric:

- **Top-down with wall faces (light 3/4).** Keep the plan, add a short south face to walls and a darker front strip to tall props, and drop a soft shadow below props by height tag. Movement, cones and clicks are unchanged. Cost: a few renderer slices in Canvas2D.
- **Tilted 3D camera over the same data (three.js).** Extrude walls from edges, props from `body.box` and height tag (tall = wall height, low = about 0.4, flat = decal), and project cones and light onto the floor as a texture made from the same 2D sight polygon the sim already computes. Use an orthographic camera, fixed or with 90-degree steps, and cut-away walls on the camera side. A single-tilt top-down (camera about 55 to 65 degrees, not 45) gives depth with far less occlusion than true isometric.

What a later switch would cost, given the sim is view-independent (render is a listener):
- **Sim, rules, tests, saves and LLM director:** nothing. `game3d` already showed identical runs over 9 scripted runs and 3600 ticks.
- **Renderer:** a new listener layer of about one engine chapter. It covers a mesh builder from map edges and blocks, a prop builder from `body` data (boxes first, models later), cone and light projection, camera-side cut-aways, picking by raycast, and camera-relative input if the camera rotates.
- **Art:** tokens (palette, line weights, glow) carry over as materials. Icons become top-face decals or reference for simple meshes. Characters need either simple stylised meshes or the CC0 kits already tried, which have known gaps: no sofa or desk, and base characters in underwear.
- **What to do now to keep the switch cheap:** keep every prop's height tag and box in data, keep cones and light as plan-space polygons produced by the sim or a shared helper rather than drawn inside the Canvas2D code, and never put gameplay meaning only into a 2D-only effect.

## 4. Recommendation

Commit now to direction A (the flat plan we already approved), upgraded with the light wall-face touch from B and real colour per prop category. The detection build-up should be shown as a fill along the cone, or an arc on the guard, in the style the Shadow Tactics deep dive describes, but drawn in our own shapes and colours.

Keep direction C, a tilted three.js camera over the same data, as the later upgrade chapter. It gives the isometric feel the owner wants, and `game3d` already proved the sim runs unchanged under it.

Reasons:
- A is the cheapest to make in code, already approved, and the clearest for stealth, since nothing hides behind geometry.
- C reuses all data and rules and solves depth sorting and facings for free.
- D, classic 2D isometric, costs the most art, has the worst readability problems, and the owner already found it confusing. Skip it.
