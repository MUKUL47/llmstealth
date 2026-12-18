# 3D critic, round 2: c1-l3 in the iso view (2026-12-18)

After 3D fix rounds 1 and 2 and the forge scale fix. The owner played it and says it "needs a lot of improvement still". The verdict, in one line: **fix round 2 brought the 2D information back and fixed the bugs, but the game still looks and feels almost the same as in round 1** (compare 04-desk.png with ../3d-r1/02-desk-room.png). What is left is art direction, framing and feedback, not bugs.

How it was checked:
- Own vite on 8861 with HMR and watch off (scratchpad config, as in 3d-fix2.md), stopped by its pid. One headless Chromium at a time on SwiftShader, 1600x900, `?view=iso&level=c1-l3&isostats&seed=7`.
- Shots are in this folder. SwiftShader runs at 1-4 fps, so movement feel was judged from frame bursts and stills, not from live play. Draws and triangles come from `window.__isoStats`.
- The speed retune, the forge character merge and the lamp-shadow job were still running, so balance, gait rates (guard `walk_cautious` played at rate 1.45) and draw counts are not judged as final.
- Read-only. No code or asset edits.

| Shot | What it shows |
|---|---|
| 00-first-screen.png | The briefing: the best screen in the game, clear and characterful |
| 01-start.png | The first gameplay frame |
| 02-walk-*.png, 03-after-first-moves.png | First steps: D walks the player into the van's hide spot, and he shows as a green hologram on the van |
| 04-desk.png | Desk room, 3 guards, cones on a warm floor |
| 05-corridor.png, 07-passage.png | Last-seen ghosts as pale full bodies, and the route label with no path |
| 06-stacks.png, 08-anteroom.png | Anteroom and vault |
| 09-route-ghost.png | Z held: per-guard tinted routes with a ring at the feet |
| 10-zoom-in.png, 11-zoom-out.png | The caught replay close-up (both, because the run was caught before the zoom took effect) |
| 12-zoom-in-yard.png, 13-zoom-out-max.png | Close-up of the player; maximum zoom-out (caught replay) |
| 14-detect-0..5.png | Detection building up next to Teague, frozen frame by frame |
| bold-cam35/cam50/walls11-cam45(-yard).png | The same spots at 35°, at 50°, and with walls at 1.1 m plus a 45° camera (sim frozen, so the guards are not drawn) |
| mock-1/2/3-*.png | The 3 bold moves, as before and after mocks |

## Reference games (what "good" looks like)

- **Shadow Tactics / Desperados III (Mimimi):**
  - Cones are flat fills with hard edges: "No gradients or fancy stuff, but sharp edges and clearly defined areas are important."
  - The dark zone carries a pattern, because colour alone fails when the bright part is not next to it.
  - On detection the spotting guard's cone is auto-selected, the game slows down, and a yellow fill travels from the guard's eyes to the player [2].
  - Desperados III adds off-screen guard markers and aiming lines as "small improvements" that make it "more accessible and less frustrating" [3].
- **Shadow Gambit (Mimimi):**
  - Moved away from Desperados III's darker realism because it was "too noisy".
  - Goal: "reduce the clutter and noise in everything", with "curated and saturated colors that made the important parts pop".
  - Walls are broken open when the camera needs a clear view [1].
- **Mark of the Ninja (Klei):**
  - Light and dark are binary. In light you see the character's colours; in dark he is mostly black with a few highlights, so "your character becomes the light gem".
  - Aim: be "very very explicit when you're hidden and when you're not" [4, 5].
- **Invisible, Inc. (Klei):**
  - Players and devs flagged the gap between what the view shows and what the vision rules do [6].
  - Unclear alarm UI was fixed with more UI and tutorialisation [7].
- **Commandos: Origins (2025):** reviewers credit lighting that "adds tension and style" at night [9]. They also "mistrusted viewcones" and called the zoomable camera imprecise [8]. The lesson: cones you can't trust undo good lighting.

## Scores

### Round-1 areas, re-scored

| Area | R1 | R2 | What changed |
|---|---|---|---|
| Readability (guards, cones, player, light/dark) | 4 | **5** | **Better:** one solid player, the x-ray only when occluded, ribbon rims and a range arc on cones. **Still weak:** cone fill is nearly invisible on warm floors (04, 09). The player is navy on navy and is found by his green outline, not his shape (01, 07, 12). The torch beam draws as a thin dark rod across the room (04, 09, 10). |
| Camera and controls | 6 | **6** | **Better:** the Z, click and wheel hints. **Same:** 35-40% of the first frame is black void (01). Maximum zoom-out barely shows more (13). No clamp. |
| Animation in play | 5 | **6** | **Better:** one figure, 1.70 m, rates about 1.0, crouch as a toggle. **Not re-judged:** the stop slide and gait rates (the retune is running). |
| HUD over 3D | 6 | **6** | **Better:** bubbles sit beside the head. **Worse at the start:** the key strip is now about 1,050 px wide (01). The "THE VAN" prompt card sits on the player's feet (01). The top cards still take 14% of the height. |
| The 4 occlusion rules | 6 | **7** | **Better:** the route ghost reads as "this guard goes there" (09). **Still:** last-seen ghosts are pale full-height people (05, 07, 14). With Z held and no guard in sight, "ROUTINE next 6 s, if nothing changes" floats under the player with no path (05, 07). |
| Level look | 6 | **6** | **Unchanged.** Unlit rooms are flat black pits, and the 2.8 m back walls are dark slabs (04, 07). The tile grid is drawn on every floor. The palette is cool and nearly monochrome, so only the lamp pools carry mood. |
| Lost from 2D | 4 | **7** | **Better:** room labels, badges, padlocks and LAST SEEN are back (04, 06, 07). **Still missing:** peek cones and the facing dot. |
| Perf budget (not final) | 5 | **5** | **Same:** desk 632 draws, 650 with Z held, still over 600. The character merge is due to fix this. Elsewhere 279-533. |

### This round's player-facing areas

| Area | Score | Why |
|---|---|---|
| **Look:** mood, palette, contrast, silhouettes | **5** | **Good:** the lamp pools are lovely (yard, desk), and the props are cohesive and chunky. **Problems:** the value structure is muddy. Most of the frame sits in a narrow dark band (walls, pits, void), so nothing "pops" the way Shadow Gambit asks. Characters are dark mid-values on dark mid-values. Guards read by their pink rim and white cap, not by silhouette. |
| **Camera and framing** | **5** | Ortho at 35° makes walls hide floors, and the default framing wastes the left third on void (01, 05). The caught-replay close-up (10, 11) is the best-looking frame in the game. The engine can frame beautifully, but play never uses it. |
| **Feel of movement and animation** | **5** | Judged from stills, so this score is capped. **The first input goes wrong:** pressing D at spawn walks the player into the van hide spot. He then shows as a green see-through figure standing on the van (02-walk-1, 03), which reads as a bug. Crouch poses read well at zoom (12). |
| **Readability of threat and safety** | **5** | Light vs dark is only in the bottom-left meter ("LIGHT DIM"), not on the player. The safe and dangerous parts of a cone are not distinct. Detection is shown by a small "!", a red slice inside the cone and the HUD word SPOTTED (14-detect-1, 14-detect-2), all small and at the edges. |
| **HUD** | **6** | Typography and the paper cards are good and on-theme. There is too much at once at the start: objective card, 2-row clock strip, caption, prompt card, long key strip and meter (01). |
| **First minute** | **4** | The briefing (00) is strong. Then the first frame shows the player as a small dark figure half under a prompt card, 40% void, a civilian talking, a lighter-flick caption and a long key strip. The objective is a "32 m" arrow with nothing in the world pointing the way. The first move then hides you in the van with a hologram glitch. |
| **Juice and visual feedback** | **4** | **Missing:** a slow-mo or auto-focus when spotted, a fill moving from the guard's eyes to the player, a screen-edge cue toward the spotter, any pop or ease on the "!", and a reaction from the player model to light. The red cone slice on detection and the caught replay are the right ideas, but they are too small or come too late. |

## Top 10 fixes (ranked by impact on the first 5 minutes)

| # | Fix | Owner | Size | Shot |
|---|---|---|---|---|
| 1 | **Camera map-fit clamp and start framing.** No void at any zoom. The first frame centres the player, the van and the first guard route. Let the maximum zoom-out show the whole yard and desk room. | game | M | 01, 13 |
| 2 | **Cones you can trust, Shadow Tactics style.** A flat unlit fill with hard edges and a dark underlay, so it holds on warm floors. A hatched pattern for the crouch-safe dim zone. The alarmed fill grows from the guard's eyes toward the player. | forge VFX + game | M | 04, 09, 14-detect-2 |
| 3 | **Player value and silhouette.** Give the player one light accent the guards don't have (a pale bag strap or scarf band) and a lighter head and shoulders. Make the light state visible on the body: in light, full colour; in dark, a flat dark body with a thin rim (Mark of the Ninja). Then thin the fat green outline. | forge character + game shader | M | 01, 07, 12 |
| 4 | **Detection juice.** A 0.3-0.5 s slow-down and an auto-pan or auto-focus to the spotter's cone. A red edge tick on the screen side the spotter is on. A pop-in "!" at twice the size, with a short scale bounce. | game | M | 14-detect-1, 14-detect-2 |
| 5 | **Kill the black pits.** Give unlit closed rooms a lit floor or a roof or plan treatment. Give the 2.8 m back walls a lit coping (round-1 P3, still open). See bold move 3. | forge | M | 04, 07 |
| 6 | **The first step must not hide you in the van.** Spawn 1.5-2 tiles off the van's hide tile, or make hiding an explicit E action. Show "hidden in van" as a badge, not a hologram on the hood. | game (map + view) | S | 02-walk-1, 03 |
| 7 | **The torch beam rod.** Replace the thin dark line with a soft additive floor cookie or a faint cone volume, or hide it at game zoom. | forge VFX + game | S | 04, 09, 10 |
| 8 | **The start HUD diet.** The van prompt becomes a small tag over the van, not a card on the player. The key strip becomes 2 short rows, or appears one hint at a time when relevant. The clock strip shows the time plus the next event until expanded. | game | S | 01 |
| 9 | **Last-seen ghost as a floor mark** (round-1 W8): a dashed outline or footprint decal, not a pale person. | forge VFX | S | 05, 07, 14-detect-1 |
| 10 | **Floor noise and the empty route label.** Show the tile grid only near the player or the cursor, or fade it. With Z held and no guard in sight, say "no guard in sight", or show nothing. | forge (grid) + game (label) | S | 04, 05, 07 |

After these, check the desk room draws again once the character merge lands (632-650 now, limit 600).

## 3 bold moves (if the owner agrees)

1. **Camera at about 50°, with map-fit and a closer default** (mock-1-camera.png: bold-cam35 next to bold-cam50).
   - At 50° the floor reads, room labels flatten into readable plates, and walls hide less.
   - Characters lose some of the "tall" read the owner complained about.
   - The 1.1 m wall cut (bold-walls11-cam45.png) changed almost nothing at game zoom, so drop it.
   - Use the close, low caught-replay camera (10) for scripted beats: the start, the vault opening, the exit.
2. **A two-value night: lit is warm and saturated, dark is one flat blue** (mock-2-lighting.png, a colour grade of 04).
   - The sim is already binary (lit and dark), so the image should be too. Lamp pools go warm and bright. Everything unlit collapses to one blue band, and characters in it go dark with a rim.
   - This puts the light meter in the world, the Mark of the Ninja way, and gives the "pop" Shadow Gambit chased.
   - It touches forge lights and materials (ambient, exposure, a tone-map LUT) and one game-side post pass.
3. **Unseen space as a blueprint** (mock-3-blueprint.png).
   - Unlit and unvisited rooms, plus the off-map margin, draw as a hatched plan instead of black pits. They fill in as you see them.
   - It fits the Ghost Ledger heist-planning fiction, removes the biggest noise source in every frame, and gives Tab and Z a home look.
   - The mock is a rough luminance mask; the real version is a forge material state per room plus a game reveal rule.

## Sources

1. Mimimi, Shadow Gambit Dev Diary #3: https://www.shadowgambit.com/why-shadow-gambit-the-cursed-crew-looks-so-different-from-desperados-iii-dev-diary-3/
2. Game Developer, "Game Design Deep Dive: Dynamic detection in Shadow Tactics": https://gamedeveloper.com/design/game-design-deep-dive-dynamic-detection-in-i-shadow-tactics-i-
3. Game Developer, "Designing the real-time stealth and combat of Desperados III": https://gamedeveloper.com/design/designing-the-real-time-stealth-and-combat-of-i-desperados-iii-i-
4. Game Developer, "Mark of the Ninja's five stealth design rules": https://gamedeveloper.com/design/-i-mark-of-the-ninja-i-s-five-stealth-design-rules
5. Destructoid, "Interview: defining 2D stealth in Mark of the Ninja": https://www.destructoid.com/interview-defining-2d-stealth-in-mark-of-the-ninja/
6. Klei forums, Invisible Inc vision-cone thread: https://forums.kleientertainment.com/forums/topic/41104-graphics-rendered-guard-vision-cone-of-wrong-size/
7. Game Developer, "Alarm systems in Klei's Invisible, Inc.": https://gamedeveloper.com/design/game-design-deep-dive-alarm-systems-in-klei-s-i-invisible-inc-i-
8. GamingBolt, Commandos: Origins review: https://gamingbolt.com/commandos-origins-review-an-isometric-blast-from-the-past
9. NoobFeed, Commandos: Origins review: https://noobfeed.com/reviews/commandos-origins-review

## Notes for the coordinator

- `10-zoom-in.png` and `11-zoom-out.png` are both the caught replay; the run was caught before the zoom took effect. The yard pair (12, 13) is the real zoom check. Renaming is blocked under ~/mukul, so the names stay.
- Another agent's Chromium (`scratchpad/fix3/shot.mjs`, started 11:14) was still running when this round ended. It was left alone.
