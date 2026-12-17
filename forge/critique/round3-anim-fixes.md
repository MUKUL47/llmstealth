# Round 3 character and animation fixes (2026-12-17)

Fixer for `critique/round3-anim.md`, the character parts of `round3-visual.md` and `round3-art.md`, and the owner decision "chunky KayKit-style cartoon". Owner questions were answered with the critic's recommendations.

Previews:
- `previews/_r3c_before.png` (the round 2 after sheet) and `previews/_r3c_after.png`: game-zoom line-up, every gait at 55 and 100 px.
- `previews/_r3c_faces.png`, `previews/*.poses.png`, `previews/_characters.png`.

Hub copy: `node tools/export-hub-characters.mjs`.

## Done

| ID | What changed | Proof |
|---|---|---|
| Owner: chunky look | The CC0 Quaternius body is reshaped through `bases/ubc-chunky.json`: head 1.45x, hands 1.3x, a shorter torso from the rig, bulk from `slim` (max 1.4), a Taubin-softened face and button eyes with a glint. Roles: guard rose cap and yoke, civilian lavender with the bag and strap, player in a whole green hood. Round 3 items fixed: a looser crotch, rounded lathe boots with a bevelled sole instead of slabs, a cut yoke instead of plank epaulettes, and a dark player belt with thin green piping, so it no longer reads as green briefs. Triangle counts: civilian 3522, guard 3680, player 3345 (budget 2.5k-4k). | `_r3c_after.png`, `_r3c_faces.png`, `_characters.png` |
| Method | Reshape rather than swap to KayKit bodies. KayKit hips sit at 0.41 m, which would scale every clip's legs 2.2x and break the speed band and naturalness gates. Leg length is kept, so all clips still fit. | DECISIONS 2026-12-17 |
| N3-13, NI3-8, owner question 4 | Rig `humanoid-v2`: 40 bones, VRM shoulders and two-joint fingers with curl axes. Legs and foot contacts are identical to v1. All 55 retarget jobs were re-run and the 19 authored clips regenerated. Every gated clip has 0 mm foot slide, and the speed band and naturalness tests are green. | `rigs/humanoid-v2.json`, `npm test` |
| N3-3, NI3-4 | Hand poses are finger bone keys baked into every clip at library build time from the clip's `hands`. Overlay masks carry their hand's fingers. They now reach every engine and scene; the hand morphs are gone. | `engine/character.mjs` `fingerFill`; Blender smoke at 0.001 mm |
| N3-1, NI3-2, owner question 1 | `turn_90_L`, `turn_90_R`, `turn_180`: stepping turns with the head leading, authored at 120°/s (play at 1.5x for 180°/s). The root carries the yaw and `rootMotion.turn` is in the clip and manifest. Planted soles drift 0.00 mm per frame, and the slide test now covers one-shots. | `clips/turn_*.json`, character.test |
| N3-2, NI3-1 (data part) | Locomotion contract in targets and in each manifest character: turn rates, turn clips over 45°, corner fillet radius per gait (speed / turn rate, at least 0.4 m), eased accel 0.4 s and decel 0.45 s with rate scaled by speed, and per-clip heel-strike `contacts` so a stop lands on one. The scene runtime that uses it is the tech fixer's. | `targets/ghost-ledger-characters.json` `locomotion` |
| N3-4, NI3-7 (data part) | Role idles: `locomotion.idle` lists the overlays per role (guard torch and belt, civilian strap). | same |
| N3-5, NI3-3 (data part) | A `gaze` socket on the head bone between the eyes for each role character; the manifest names it. | manifest `gaze` |
| N3-4 bag | The satchel moved to the back of the left hip. A new test checks that the left forearm and fist stay out of the bag box in every clip she plays. | pose.test "satchel" |
| N3-7 | Run: about 20° trunk lean, arms pumped harder, knee lift 1.6. Best-phase IoU against the walk at 55 px went from 0.82 to 0.74. `validate/silhouette.mjs` measures it in JS, with no browser, and `silhouette.test.mjs` gates it at 0.76 or less, with sneak and crouch further from the run than the walk is. | silhouette.test |
| Guard walk bob | 8.8 cm became 3.8 cm (a lower hip, so the knee no longer vaults); there is a test for it. | pose.test |
| N3-8 (half) | sneak_fast: the knee at contact opens from 59° to 54.5° and lean goes from 30° to 40°, so the height tier still passes (87% of standing). | pose-metrics |
| N3-9 | Button eyes look straight ahead: no side-eye. | `_r3c_faces.png` |
| N3-11, NI3-6 (viewer) | A base clip change cross-fades over 0.25 s and keeps the gait phase (all loops start on the left heel strike). Renderers pass `fade: false`. | `viewer/character-player.js` |
| Kits (N3-13) | v2 kits for Godot (shoulders and fingers), Unity (finger names with spaces, thumb names shifted), Unreal (clavicle chains) and Blender. Unreal IK goals and the whole script are marked **UNVERIFIED** (never run in an editor). The Unity `.ht` is marked unverified. v1 kits are kept. | `kits/*/humanoid-v2.*`, README table |
| Coverage | KayKit `dead_a`/`dead_b` poses, `death_a`/`death_b`, `interact`; UAL1 pistol idle, aim, shoot and reload; trimmed `startled` and `look_around_B`. 100STYLE (CC BY 4.0, official Zenodo record, range-read): `style_crouch_walk` (0.67 m/s), `style_dark_walk` (0.53 m/s) and both idles, credited in clip references, the manifest, glTF copyright and CREDITS.md. The imported library holds 49 clips. | `clips-imported/index.json`, `sources/SOURCES.md` |

## Not done or half

- **Walk/run IoU 0.45:** not reachable for two running gaits on one body. The real fix is owner question 3 (a game walk of about 2 m/s); it is the owner's call.
- **N3-8:** the knee only opened about 5°. The art critic's height tier (sneak at 15% or more lower) pulls the other way.
- **Scene-side work** (N3-6, N3-12, NI3-5, the scene half of NI3-1/3/7): the scene runtime belongs to the tech fixer; the forge now ships the data it needs.
- **Socket guesses:** `belt_thumb`, `strap_grip` and `torch_carry` were tuned until the 4 cm overlay test passes on the chunky bodies, not measured on the mesh.
- **Per-role faces and skins** (owner question 5): deferred, as recommended.
- **100STYLE retargets** slid about 290 mm before the foot lock, the same as the CMU sneak takes. The gate keeps the warning.
- **Crouch turn variants:** not authored.

## Sources (8 web searches or fetches used)

- KayKit Adventurers: per-character triangles (4,337-6,456) from a third-party Unity listing ([unityassetcollection.com/?p=53841](https://unityassetcollection.com/?p=53841)); [kaylousberg.itch.io/kaykit-adventurers](https://kaylousberg.itch.io/kaykit-adventurers) (CC0, rigged).
- Turn in place: Epic, "Adapting Lyra animation to your UE5 game" ([unrealengine.com/tech-blog/adapting-lyra-animation-to-your-ue5-game](https://www.unrealengine.com/tech-blog/adapting-lyra-animation-to-your-ue5-game)): the root yaw offset follows the turn animation's rotation speed. Gwen Frey, GDC 2018 Animation Bootcamp "Tricks of the Trade" (turn in place on a prototype). GDC Vault, "Animation Driven Locomotion for Smoother Navigation" ([gdcvault.com/play/1015614](https://www.gdcvault.com/play/1015614/Animation-Driven-Locomotion-for-Smoother)). Williams, *The Animator's Survival Kit* (eyes lead the turn, from memory). Bollo, "Inertialization", GDC 2018 (cited by the critic; it is the upgrade path for the viewer cross-fade).
- 100STYLE: [zenodo.org/records/8127870](https://zenodo.org/records/8127870) (licence field CC BY 4.0; 100STYLE.zip 1.47 GB) and [ianxmason.github.io/100style](https://ianxmason.github.io/100style); Mason, Starke and Komura 2022.
- Unity human bone names (finger names with spaces, thumb Proximal/Intermediate/Distal): from memory of HumanTrait.BoneName, **not verified** this round.
