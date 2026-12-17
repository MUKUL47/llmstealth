# Player view and information model

Source: DESIGN.md "Owner: information model = Option B" and "Player view" (2026-12-17), owner playtest note (2026-12-17), `game/packages/client/src/player-view.ts`, `detect-view.ts`. Earlier context: DESIGN.md Look tests (top-down "feels like cheating").

## Rules (Option B, owner, kept as default)

- The map layout is always known. Only characters hide.
- Guards, their cones and speech bubbles behind closed doors or walls are hidden until a door opens or the player peeks (2 s reveal).
- Visibility is computed from the player with clear rays: walls, closed doors and tall props block; light does not matter for what the player sees.
- A faint "last seen" ghost marks where a guard was last seen and fades over 20 s.
- Sound always passes: footsteps, edge pings, noise rings, footstep pulses (position only) for heard-but-unseen guards.
- Cameras stay visible.
- The HUD meter still counts every observer, seen or not.
- Accessibility: "Show all guards" (off by default; always on in Easy).
- Owner playtest: this builds suspense and doesn't spoil routes. Critics improve it; nobody removes it.

## Camera (2D)

Top-down, follows the player, zoom shows about 12 m of height (follows screen height). Leans up to 2 m toward the cursor and zooms out slightly when still (opt-in). Tab eases out to the whole level (overview with pins).

## 3D translation

This is the most 2D-specific system, and most of it becomes natural in 3D.

| 2D concept | 3D version |
|---|---|
| Hidden guards behind walls | Natural occlusion. Nothing to compute for the view. |
| Peek reveal for 2 s | Crack a door, lean round a corner, or look under a door (first person: physical; third person: camera to the gap). |
| Last-seen ghost | A faded marker or silhouette in the world where the guard was last seen, fading in 20 s (keeps the "remembered" feel). |
| Footstep pulse through walls | Sound-driven x-ray pulse or a directional sound indicator; with headphones (HRTF), audio alone may do. |
| Layout always known | Map screen (Tab) with the floor plan and pins; optional minimap. First person needs the map more. |
| Camera lean toward cursor | Third person: shoulder camera; first person: free look. |
| Overview zoom | Map screen. The top-down overview could also be a tactical planning view before the mission (a possible keeper from 2D). |
| "Show all guards" | Outline-through-walls assist (common in 3D stealth). |

First person loses everything behind and beside the player; third person keeps a wide view and around-the-corner peeks from the camera, which is closer to the 2D game's fairness.
