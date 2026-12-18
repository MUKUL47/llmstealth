# Power, lights and breakers

Source: `game/packages/senses/src/light.ts`, `game/packages/world-rules/src/facility.ts` (circuits, fuses), `packs/art/STYLE.md` (Light, Shadows), `packs/art/tokens.json` `light`. Owner rules: DESIGN.md 2026-12-16 (feel target: light changes how far guards see), 2026-12-17 (power cut, shadows, art rounds 2 and 3, levels round 3: breaker fixer).

## Gameplay light

- Each lamp has a position, radius, intensity (0..100%), colour, group, on/off and an optional flicker preset. Typical ceiling lamp radius 2.6 to 3.8 m. Office lamps are warm white (art round 3).
- Light at a point = sum of lamps that reach it with a clear line (walls, blocks, closed doors, open leaves and tall solids stop light; low furniture does not), with a falloff of 1.0 at the lamp, 0.5 at 45% of the radius, 0 at the radius.
- Bands: DARK below 0.15 (you are hidden from range), DIM below 0.4, LIT. Shown on the HUD light meter.
- Light changes sight range: range x (0.3 + 0.7 x light), and fill speed (x0.25 in the dark to x1.0 lit).
- Mood lights (monitor screens, rack LEDs, the player's faint glow) colour the dark and never expose the player.
- Flicker presets: steady, screen, buzz (a tired tube), dying (drops in a 4.3 s cycle). Flicker also applies to gameplay light: what looks lit counts as lit.
- The sim samples light on a grid of 2 x 2 cells per metre; the renderer uses the same grid for the light mask, cones and fog.
- Zones also carry a base light value (0.15 to 0.9) used where no lamp reaches.

## Switches, circuits, fuse boxes

- A light switch toggles one light group (`lights_switched`). Switching off is a distraction (lights_off): the nearest guard who sees the group dark comes to relight it, and remembers it (wary).
- A circuit groups lamps and powered devices. A fuse box cuts or restores one or more circuits (`power_cut`, `power_restored`); powered devices on it stop.
- A breaker can auto-restore after a set time (Dead Hours breaker B3: 30 s), can cover more than one circuit (B3: the UPS room and the server wing), and can point the answering guard at another box first (`checkFirst`).
- A box can name its fixer (the rota's man, Dead Hours: Pike): only he answers, wherever he is; he walks to the `checkFirst` box, then the real one, and works it within 2 m (levels round 3). The fixer can change with the facility clock's route set (`fixerBySet`, c1-l3 stacks breaker: Lowell before the 03:55 shift change, Teague after).
- The facility clock can turn a circuit on with a step (c1-l3 vault lights at 04:00), ramp or pulse lights, or cut a zone through its fuse box; lights it changes count as the guards' expected state.
- A guard fixes power at the box; the reset takes 25 s after the cut (`power_cut` reset time) so the window is about half a patrol cycle.
- Dead Hours' target rack has a violet status light off the fuse circuit, so the objective stays visible in a power cut.

## Shadows

- Contact shadows: polish only, non-directional, weak (never darker than the dark-area marking, so they never read as hiding spots).
- Lamp shadows (later): only from the gameplay light grid. A shadow that looks dark must count as dark. No sun-style directional shadow indoors.

## Look of dark (2D)

The "night" style: dark areas are about a third of lit brightness, with a cool ambient tint. The validator requires lit at least 2x dark for every room tint.

## 3D translation

| 2D concept | 3D version |
|---|---|
| Light grid sampled by the sim | Keep a gameplay light grid (or probe volume) baked from lamp data, separate from the renderer's lighting. Real-time lighting will not match the sim exactly; the rule "what looks dark is dark" requires the renderer's lamps to come from the same data and to be checked against the grid. |
| Falloff stops | Use the same falloff curve for the 3D point/spot lights (custom attenuation), or bake the grid from the rendered lights. |
| Light blocked by tall props | 3D shadows from tall props happen naturally; low props cast shadows in 3D that the sim ignores: either let low props cast no gameplay shadow (as now) and keep their rendered shadow faint, or add them to the grid. |
| Dark style overlay | Real darkness. Readability risk: a 3D player can't see in true dark. Need a minimum ambient, a light-meter HUD, and possibly a dark-adaptation or outline assist. |
| Lamp icons are editor-only | 3D needs visible light fixtures: ceiling panels, tubes, desk lamps, emergency and exit lights. |
| Switch / fuse box icons | Wall switch plates, fuse box with a door and breakers, an animated lever. |
| Power-cut "room goes dark" beat | Lights fade with a flicker and a sound; emergency lights may come on (design call). |
| Guard torch (art round 3: drawn at the cone's root, visual only) | A real spotlight on the guard; it lights the player in 3D, so either keep it cosmetic against the gameplay grid or make it part of the grid (a moving lamp). Torchlight under a closed door is natural in 3D with a door gap. |
| Late-evening Open Plan, planned daylight in c5-l3 (windows as light sources, blinds as switches, bible E47) | Window light as a gameplay lamp with a blinds state; in 3D, real sun through windows driven by the same data. |

### Built in the iso game (2026-12-18)

Source: `forge/DECISIONS.md` (lamp occlusion and character merge; lamp range from the sim radius; loop 1 art fixes; lamp stubs), `team/handoff/3d-fix3.md`, `3d-look.md`, `loop1-fixB.md`; `game/apps/web/src/iso/look.ts`.

- **Lamp range rule:** a rendered lamp's range is the slant distance from the fixture (2.4 m up) to the sim radius ring on the floor, hypot(radius, 2.4 m); its intensity is rescaled so the floor under the lamp keeps its brightness. So the rendered pool ends where the sim's light ends (c1-l3: ranges 2.7-4.0 m). Declared in the forge map mapping as `lamps.rangeFrom: "simRadius"`; it replaces the game's earlier runtime fit.
- **Lamp occlusion mask:** baked, top-down in world XZ because the sim's light rule is 2D: one texture channel per lamp, shared by lamps whose ranges don't overlap (c1-l3: 15 lamps in 4 channels, a 5.5 KB PNG), plus each lamp's visibility polygon. It adds no real-time shadow light. Contract: `extras.forge.lightMask` on scenes and lights. Result: behind the lift reads dark, as the sim says.
- **Two-value night grade:** the view grades every surface from the sim's light field (packed into a texture with the same bilinear read as the sim), split at the light meter's dark band (150 permille): warm where the meter would not say DARK, one cool slate otherwise. This is how the rule "what looks dark is dark" is kept in the iso game. The field is 8-bit, so a point within 1/255 of the band edge can flip (invisible in practice).
- **Lamp colour:** plain pools are sodium amber (lens `lit.lamp` #c89048 at emissive 0.55 since loop 2; was #f0b860 at 1); server, vault and exit lamps keep their meaning colours through material states.
- **Visible source:** each pool lamp gets a small `lamp.stub` that fades to about 25% where it covers a character (game side, still open). Since loop 2 (2026-12-18) it is a small dark-ringed amber pendant: a 0.22 m disc (was a 0.32 m light-grey ring) with a `metal.dark` ring hung from a 0.24 m dark drop rod at about 2.45 m, lens at emissive 0.55 (3x less light than before), anchor radius 0.11 m; the full ceiling fixture stays hidden in iso because it floats over the cut walls.
- Lit-lamp budget per set pixel: the 4 nearest lamps (a three.js cost choice, see 2d-to-3d.md).
