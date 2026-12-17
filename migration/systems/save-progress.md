# Save and progress

Source: `game/packages/shell/src/save.ts`, `screens/settings.ts`, `game/packages/headless/src/checkpoint.ts`, DESIGN.md "Menus/saves" and "UX round 3" (2026-12-17), `content/story/campaign.json`, `CAMPAIGN.md`, `team/missions/CAMPAIGN-BIBLE.md`.

## Save data

One local save (browser storage key `ghostledger.save`, version 2) with a `.bak` backup copy and step-by-step migrations between versions. Export and import as a JSON file; reset settings; erase progress.

| Field | Holds |
|---|---|
| settings | game (difficulty), assist (detection 50-150%, game speed 70-100%, rewinds keep stars), audio (incl. headphones, approach cue off by default), controls (bindings), accessibility, display |
| progress per level | cleared, 3 star flags, best time, gadgets earned, badges earned (won runs only; they only accumulate) |
| last level | for Continue |
| checkpoint | level, checkpoint id, tick (missions with par over 6 minutes save on first entry to a safe room; first user c1-l3, par 370 s, the stack aisles; the facility clock's state is part of the snapshot) |
| tips | first-time action prompts already shown (each shown once per save) |
| onboarded | the one-time difficulty and "show all guards" card was answered |
| introSeen | the cold open played (UX round 3; first launch goes straight into the prologue dossier, the menu appears after the prologue); added without a version bump |

Runs only add: a worse run never removes stars or gadgets.

## Progress flow

Prologue (HO-0100) first; "Next contract" follows the campaign order Prologue, Open Plan, Dead Hours, Records Vault (levels round 3); the demo can still jump from the prologue straight to Dead Hours. Gadgets unlock per chapter and join the loadout when a level is cleared (loadout screen planned). Sandbox and editor maps have everything available.

Planned: campaign flags carried between missions (c3-l1 relay leads to c3-l2 camera feeds; c4-l1 place card to c4-l3; chapter-1 traces become c5-l3 Day Rate's crew stops); play style carries over from chapter 2 (killing or going loud adds a guard and a contract line); a "file" that grows with lethal play and is used in chapter 5.

## 3D translation

Same data. 3D levels usually run longer, so more of them will cross the 6-minute checkpoint line; the safe-room rule and save slot carry over.
