# Save and progress

Source: `game/packages/shell/src/save.ts`, `screens/settings.ts`, DESIGN.md "Menus/saves" (2026-12-17), `content/story/campaign.json`, `CAMPAIGN.md`.

## Save data

One local save (browser storage key `ghostledger.save`, version 2) with a `.bak` backup copy and step-by-step migrations between versions. Export and import as a JSON file; reset settings; erase progress.

| Field | Holds |
|---|---|
| settings | game (difficulty), audio, controls (bindings), accessibility, display |
| progress per level | cleared, 3 star flags, best time, gadgets earned |
| last level | for Continue |
| checkpoint | level, checkpoint id, tick (reserved; levels have no mid-level checkpoints yet) |
| tips | first-time action prompts already shown (each shown once per save) |
| onboarded | the one-time difficulty and "show all guards" card was answered |

Runs only add: a worse run never removes stars or gadgets.

## Progress flow

Prologue (HO-0100) first; "Next contract" follows the play path (prologue, Dead Hours, Open Plan in the demo; the campaign order after). Gadgets unlock per chapter and join the loadout when a level is cleared (loadout screen planned). Sandbox and editor maps have everything available.

Planned: campaign flags carried between missions (c3-l1 relay leads to c3-l2 camera feeds; c4-l1 place card to c4-l3); play style carries over from chapter 2 (killing or going loud adds a guard and a contract line); a "file" that grows with lethal play and is used in chapter 5.

## 3D translation

Same data. A 3D build adds per-level checkpoints only if levels get longer (3D levels usually do); the save layout already has the slot.
