# Player view and information model

Source: DESIGN.md "Owner: information model = Option B" and "Player view" (2026-12-17), owner playtest note (2026-12-17), round 3 art, UX, audio and story entries, `packs/art/STYLE.md` (Critic round 3), `game/packages/client/src/player-view.ts`, `detect-view.ts`. Earlier context: DESIGN.md Look tests (top-down "feels like cheating").

## Rules (Option B, owner, kept as default)

- The map layout is always known. Only characters hide.
- Guards, their cones and speech bubbles behind closed doors or walls are hidden until a door opens or the player peeks (2 s reveal).
- Visibility is computed from the player with clear rays: walls, closed doors and tall props block; light does not matter for what the player sees.
- A faint "last seen" ghost marks where a guard was last seen and fades over 20 s; since art round 3 it keeps his last cone dashed and ages as it fades.
- Hidden-guard tracks (art round 3): an unseen guard leaves footprint pairs in the guard colour that show his heading, and his torchlight moves under closed doors on his side. The guard himself stays unseen.
- LAST SEEN mark for the player: where a guard who lost track thinks the player is (`suspect`).
- Hard mode removes noise rings, last-seen ghosts and the LAST SEEN mark.
- Sound always passes: footsteps, edge pings, noise rings, footstep pulses (position only) for heard-but-unseen guards. A listen stance (hold still 1 s) dips the room and raises guard sounds; audio only, no x-ray. An optional approach cue (off by default) rises when an unseen guard closes in.
- Overheard speech from unseen guards shows as captions by default; the speaker is named only once Tally has seen him (story round 3).
- Cameras stay visible.
- The HUD meter still counts every observer, seen or not.
- Accessibility: "Show all guards" (off by default; always on in Easy).
- Owner playtest: this builds suspense and doesn't spoil routes. Critics improve it; nobody removes it.

## Camera (2D)

Top-down, follows the player, zoom shows about 12 m of height (follows screen height). Leans up to 2 m toward the cursor and zooms out slightly when still (opt-in). Tab (UX and art round 3) is a full-screen zoomed-out level with in-world labels and pins and nothing over it: every HUD panel hides; the map panel lives in the pause menu's Map tab. Photo mode (F2) freezes the run, hides HUD and arcs, and pans and zooms freely.

## 3D iso view (decided and built 2026-12-17)

Source: DESIGN.md iso occlusion entry and owner answers (2026-12-17), `team/research/iso-occlusion.md`. 2D is retired; the target is a fixed iso camera. Full camera, occlusion and walk-mode camera values are in 2d-to-3d.md ("Camera and occlusion rules", "Camera spike").

- Option B holds unchanged. Walls are cut low level-wide, so the camera sees every room; therefore rendering, not geometry, must enforce the rule: a guard the character can't see draws **only as traces** (pulse, last-seen ghost, torch under the door). Needs a per-guard "known" flag (line of sight, peek, open door) that picks visible, x-ray rim or traces only.
- All known guards' cones show at once, with detection wedges; off-screen markers for known guards.
- Route ghost: hold a key to see known guards' next 6 s; time slows while held. Previews obey the known rule (no wall hack).
- Lure forecast from chapter 2: an assist (Easy and Normal on, Hard off) that costs the ghost star.
- Built (3D steps 3-4, c1-l3): "known" = this file's existing visibility set (or Show all guards); unknown guards are both dropped from the frame and their nodes gated; Z holds the route ghost at 0.3x; all known cones clipped by walls with a filling wedge. Off-screen markers in 3D are not built (the 2D arrows still show). Details in 2d-to-3d.md "Built in the game".

## 3D translation

Written before the iso decision, for a first- or third-person rebuild. This is the most 2D-specific system, and most of it becomes natural in 3D.

| 2D concept | 3D version |
|---|---|
| Hidden guards behind walls | Natural occlusion. Nothing to compute for the view. |
| Peek reveal for 2 s | Crack a door, lean round a corner, or look under a door (first person: physical; third person: camera to the gap). |
| Last-seen ghost | A faded marker or silhouette in the world where the guard was last seen, fading in 20 s (keeps the "remembered" feel). |
| Footprints of unseen guards | 2D-only trick (the player could never see the floor behind a wall). 3D: drop it, or keep it as a stylised assist (faint prints on the floor through walls), or replace with sound. |
| Torchlight under closed doors | Natural in 3D: a real torch beam leaking through a door gap and under the door. Needs door gaps in the kit and a dynamic light. |
| Footstep pulse through walls | Sound-driven x-ray pulse or a directional sound indicator; with headphones (HRTF), audio alone may do. |
| Layout always known | Map screen (Tab) with the floor plan and pins; optional minimap. First person needs the map more. |
| Camera lean toward cursor | Third person: shoulder camera; first person: free look. |
| Overview zoom | Map screen. The top-down overview could also be a tactical planning view before the mission (a possible keeper from 2D). |
| "Show all guards" | Outline-through-walls assist (common in 3D stealth). |

First person loses everything behind and beside the player; third person keeps a wide view and around-the-corner peeks from the camera, which is closer to the 2D game's fairness.
