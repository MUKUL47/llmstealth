# Accessibility checklist (C21)

QA lead, 2026-12-17. Review only: nothing in game/, packs/ or content/ was changed.

**What was measured.** The demo was built (`pnpm build`) and run from `game/apps/web/dist` at 1600x900 in headless Chromium, using the `?harness` hook. The player was staged in front of `guard-post`, and shots were taken at each detection stage. Text and background colours come from computed styles and from screenshot pixels. Contrast is the WCAG ratio, the same one XAG 102 uses. The colour-blind shots use Machado 2009 matrices at full severity, applied in linear RGB. All shots are in `team/qa/shots/a11y-*`.

**Caveat.** The demo bug-fix slice (input, facing, pad glyphs, HUD) was editing `apps/web/src/demo.ts` while this ran. The build tested is the one from before that change landed. Rows marked † are to be re-checked once that slice is in.

**Priority.**
- **D**: must for the demo. The owner and testers play it.
- **R**: must for release (C22).
- **N**: nice to have.

**Status.**
- **pass**
- **fail**: built but wrong.
- **not built**
- **n/a**

**Owners** (from `team/TEAM.md`):
- tech: game/ code, including apps/web, render-canvas2d and input
- ux: packs/ui
- art: packs/art
- audio: content/audio and packages/audio
- design: content/design
- story: barks and strings

## Sources

- Game Accessibility Guidelines, full list: https://gameaccessibilityguidelines.com/full-list/ (GAG, levels basic / intermediate / advanced)
- Xbox Accessibility Guidelines v3.2, index: https://docs.xbox.com/build/game-principles/accessibility/xbox-accessibility-guidelines
- XAG 101 text display: https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101 (PC: at least 18 px body height at 1080p; scales to 200 %)
- XAG 102 contrast: https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102
  - Ratios: 4.5:1 for standard text and important visuals; 3:1 for large text and inactive items; 7:1 in a high-contrast mode.
  - Text over a non-solid background is measured against the lowest-contrast area behind it.
- XAG 104 subtitles and captions: https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/104
  - Caption important sounds, with arrows that show direction.
  - Name the speaker.
  - Bark captions can be turned on separately.
  - The background has adjustable opacity.
  - At most 2 lines of about 40 characters.
- XAG 118 photosensitivity: https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/118
  - A flash is a luminance change of 10 % or more.
  - It fails at more than 3 flashes a second over about 20 % of the screen.
  - Saturated-red flashes have a lower threshold.
  - High-contrast stripes covering 20 % or more of the screen also fail.
- The Last of Us Part II accessibility options: https://www.playstation.com/en-hk/games/the-last-of-us-part-ii/accessibility/
  - Awareness indicators with direction, an audio-ping listen mode and a high-contrast display.
  - "Reduced enemy perception", "invisible while prone", hold-to-toggle, and repeated-press-to-hold.
  - Shake slider, bark subtitles with direction arrows, and slow motion.
- Sniper Elite 5 (Xbox Wire): https://news.xbox.com/en-us/2022/05/18/scoping-out-the-accessibility-features-of-sniper-elite-5/
  - Sniper Elite 4's stealth relied on colour, which colour-blind players struggled with.
  - Sniper Elite 5 adds colour-blind presets for awareness markers, a separate awareness-cue volume, and subtitles with speaker names.
- Ubisoft, Assassin's Creed Mirage detection feedback: https://news.ubisoft.com/en-us/article/4gDuMRKW25Z4eOLVSZBrvx (the detection meter changes shape between states and searchers get a "?" icon; Valhalla changed colour and sound only)
- Can I Play That, Dishonored 2 Deaf/HoH review: https://caniplaythat.com/2020/06/10/dishonored-2-deaf-hoh-review/ (3/10: small subtitles and few visual cues; stealth dialogue and ambient sounds are lost to Deaf players)
- Mega Cat Studios, FNAF Into the Pit: https://unity.com/en/blog/mega-cat-studios-accessibility-five-nights-at-freddy-s (no threat signalled by sound alone; "noise vignettes" show where sounds come from)

What players praise in stealth games, in one line: being told where the eyes and ears are without needing colour or sound (glyph, shape, arrow and a caption with direction), and being able to slow detection down.

## Measured numbers

### DOM HUD text (demo.html)

The panel is `#10141bcc` (80 % alpha) over the map. Backgrounds were sampled behind it.
- "Typical" is the open plan at night: (23,26,34).
- "Worst" is the panel over a wall band `#a9b1be`, which can happen when the camera scrolls.

| Element | Colour | Size | Typical | Worst | Verdict |
|---|---|---|---|---|---|
| Objective title (mission name, caps) | #e8a948 | 11 px | 8.45 | 6.15 | Contrast passes. Size fails (11 px, below UI.md's own 14 px) |
| Objective line | #c9d2df | 13 px | 11.40 | 8.30 | Contrast passes. Size fails |
| "Optional:" line, results misses, `.hint` | #7d889a | 12 px | 4.85 | **3.53** | Fails 4.5:1 in the worst case. Size fails |
| Keys strip | #7d889a / #c9d2df bold | 12 px | 4.90 / 11.5 | 3.5 / 8.3 | Dim part fails in the worst case. Size fails |
| Prompt card (verb, key cap) | #c9d2df on #0d1118ee | 12 px, key 11 px, name 10 px | ~12 | ~11 | Contrast passes. Size fails (10-12 px) |
| Toast | #c9d2df | 13 px | 11.40 | 8.30 | Contrast passes. Size fails |

At 1600x900, a 13 px font is about 16 px at 1080p. XAG 101's PC minimum is 18 px body height, so every HUD string is under it.

### Canvas detection HUD (bottom left, `hud.panel` at 0.92)

| Text | Token | Ratio (typical / over wall) |
|---|---|---|
| UNSEEN, LIGHT LIT | hud.text #e8ecf3 | 14.1 / 13.5 |
| CURIOUS | state.curious #c8ccd4 | 10.4 / 9.9 |
| SUSPICIOUS, ALERTING (start) | state.suspicious #e0a24a | 7.5 / 7.2 |
| SPOTTED | state.alert #ec5b6f | 5.0 / 4.8 |
| LIGHT DARK | state.hidden #8fb4d9 | 7.7 / 7.4 |
| Empty pip outline | text.dim #4a5568 | **2.2 / 2.1**: fails 3:1 for a non-text item |

Text is 14 px; the measured cap height is about 10 px.

### World marks against the floor

The plain floor is `#141922`. The lit floor next to the guard was sampled at (63,52,36).

- Every role, cone and state colour is at least 5:1 on the plain floor.
- On the lit floor, these drop to about 3.5:1: `state.alert` and `cone.alert` (3.64), `role.guard` (3.57) and `state.calm` (3.47, the noise rings). That passes 3:1 for large marks but not 4.5:1.
- `text.label`, the room names: 4.1 on the plain floor, **2.8** on the lit floor.

### Colour-blind distance (CIE76 ΔE; under about 10 is easily confused)

| Pair | Normal | Protan | Deutan | Tritan |
|---|---|---|---|---|
| suspicious vs alert (cone amber vs cone red) | 57 | 50 | 31 | 38 |
| player green vs guard red | 97 | 47 | **19** | 96 |
| guard red vs alert red | 13 | **4.9** | **9.0** | 16 |
| interactable amber vs guard cone / suspicious amber | **13** | **6.8** | **7.0** | 14 |
| civilian lavender vs camera violet | 19 | 11 | **7.1** | 15 |
| locked door red vs guard red | **0** (same hex) | 0 | 0 | 0 |

**What the shots show.**
- `a11y-02-stage-*-cvd-deutan.png`: player, guards, guard cones, interactables and the light meter all turn the same yellow-olive.
- The red spotted cone is barely different from the amber suspicious cone.
- Shape still separates the characters: player triangle, guard square, civilian dot.
- The HUD word, glyph and pip count still carry the stage. So "never colour alone" holds for the stage, but not for "which cone is the dangerous one".

## Checklist

### Vision

| # | Item | Pri | Status | Notes and evidence | Owner |
|---|---|---|---|---|---|
| V1 | HUD text contrast of at least 4.5:1 against the worst background (XAG 102, GAG basic) | D | **fail** | The dim `#7d889a` text is 3.53 over a wall. The empty pip is 2.2. Fix: make the panel opaque enough, or lift the dim text to about `#a1adc2` (`hud.textDim`, already in the tokens). The demo uses its own CSS vars instead of `hud.*` tokens | tech (apps/web), art (tokens) |
| V2 | Default text size of at least 18 px at 1080p (XAG 101); UI.md asks for at least 14 px | D | **fail** | HUD text is 10-13 px, the caught and pause card hints 12 px | tech (apps/web), ux |
| V3 | Text size setting, up to 200 % | R | not built | The settings screen is "later" in UI.md | ux |
| V4 | Detection stage never shown by colour alone | D | pass | The HUD shows glyph + word + pips. Over-head `?` / `!` glyphs, outline vs solid | — |
| V5 | Dangerous cone readable without red/green vision | R | **fail** | In deutan, an amber cone and an alert-red cone differ only slightly (ΔE 31, mostly lightness). Add a non-hue cue to the alert cone, for example a solid edge line or a hatch, or offer colour presets (Sniper Elite 5 pattern) | art, tech (render-canvas2d) |
| V6 | Player and guard told apart without hue | D | pass (by shape) | Triangle vs square mark. Deutan ΔE is 19. Keep the shapes in every future sprite | art |
| V7 | Meaning colours unique | R | **fail** | `interactive.locked` == `role.guard` (`#d9677a`). The interactable amber is about 7 from the guard cone amber in CVD, and the light-meter "on" pips are amber too | art |
| V8 | Colour-blind presets or custom colours for detection and cones (XAG 102, GAG basic) | R | not built | — | art, ux |
| V9 | High-contrast mode at 7:1 (XAG 102) | N | not built | Darkening the floor and props and outlining characters would cover most of it | art, tech |
| V10 | Off-screen observers shown with direction | D | pass | `offscreenArrows` draws a ring, glyph and arrow at the edge | — |
| V11 | Noise readable: rings for player and world sounds | D | pass (player) / **fail** (guards) | Rings are drawn for sim `noise`. They are `state.calm` grey at 0.3-0.55 alpha: 3.5:1 on a lit floor, faint. Guard footsteps emit no noise event, so there is nothing to show | tech (sim), art (ring alpha) |
| V12 | Room labels readable | N | fail | `text.label` is 2.8:1 on a lit floor | art |
| V13 | Screen shake off with reduced motion, and a shake slider | D / R | pass (D) / not built (R) | No shake or spotted vignette in this build: STYLE.md lists them, the renderer does not draw them yet. When added, honour `prefers-reduced-motion` and add a slider (TLOU2 pattern) | tech, ux |
| V14 | `prefers-reduced-motion` honoured | D | partial | Interactable breathing and ping and the detection pulse switch off. Light flicker (`buzz`, `dying`, `screen`) ignores it | tech (render-canvas2d) |
| V15 | Readable at a glance which tiles are dark (safe) | D | pass | The LIGHT meter has 5 pips plus the words DARK / DIM / LIT. The player glyph dims when hidden | — |

### Hearing

| # | Item | Pri | Status | Notes and evidence | Owner |
|---|---|---|---|---|---|
| H1 | No essential information by sound alone (GAG basic) | D | **fail** | Guard footsteps, barks (`state` curious / search / chase) and stingers are audio only. Detection stages also have a visual, so stingers are OK. Barks and guard approach are not | tech, audio |
| H2 | Captions for barks (speaker, direction arrow), toggled on their own (XAG 104, TLOU2) | R | not built | UI.md lists "subtitle line for sound cues" as later. No bark text exists in strings yet | ux, story, audio |
| H3 | Caption or HUD cue for the alarm and siren, lockdown, "body found" and radio call | D (alarm) / R | not built | There is no alarm HUD. The demo map's events reach the audio only | ux, tech |
| H4 | Visual for important world sounds (doors, a coin landing, device loops) with direction | R | partial | Coin landing and device pulses show rings. Doors and device loops have no off-screen cue | art, tech |
| H5 | Guard footsteps heard or seen | R | not built | SOUND.md: "the sim emits footstep noise for the player only". The sim needs to emit guard footsteps before audio or a visual can use them | tech (sim), audio |
| H6 | Separate volume for awareness cues (stingers) | N | not built | `settings()` takes master / music / sfx / muted only | audio |
| H7 | Mute without losing information | D | pass | M toggles mute with a toast; visuals stay | — |
| H8 | Captions can be turned on before any sound plays (GAG intermediate) | R | not built | Needs the settings screen on boot | ux |

### Motor

| # | Item | Pri | Status | Notes and evidence | Owner |
|---|---|---|---|---|---|
| M1 | Full gamepad parity: move, crouch, run, use, second action, throw, pause, restart | D | **fail** † | In the tested build only movement reads the pad (`moveIntent`). Use, throw, pause and restart read keyboard codes only. The fix slice in flight adds pad buttons, glyphs and right-stick facing. Re-check after it | tech (apps/web, input) |
| M2 | Rebinding (GAG basic, XAG 107) | R | not built (UI) | `@llmstealth/input` supports rebinding (tested). There is no controls screen | ux, tech |
| M3 | Hold vs toggle for crouch, run and subdue (GAG intermediate, TLOU2) | R (crouch D) | not built | Crouch is hold-only (`C`, pad L1 / L3) and must be held for the whole sneak. Toggle crouch is the single biggest motor ask. Run is hold-only | tech (input), ux |
| M4 | No button mashing or QTEs | D | pass | None exist | — |
| M5 | Subdue timing assist (GAG advanced: no precise timing) | R | not built | Subdue is a 30-tick (1.5 s) hold that breaks if the target turns. Options: a press-to-start toggle, shorter hold ticks under an assist flag, or pausing the target turn during the hold. These are design numbers | design, tech (combat) |
| M6 | One-hand friendly: no chords required | N | partial | Run = Shift + WASD. With the C hold, sneaking needs 2 keys held all the time | ux |
| M7 | Mouse not required | D | pass † | The coin throw falls back to 3 tiles ahead of facing when there is no mouse | — |
| M8 | Page zoom or pinch does not break the HUD | N | † | The fix slice handles ctrl+wheel. Re-check | tech |

### Cognitive

| # | Item | Pri | Status | Notes and evidence | Owner |
|---|---|---|---|---|---|
| C1 | Objective reminder on screen (GAG intermediate) | D | pass | The top-left panel shows the current objective and optional ones. Done items are struck through and toasted. The strike-through is grey: add a check mark (UI.md rule) | tech (apps/web) |
| C2 | Pause anywhere, and the clock stops | D | pass (keys) / **fail** (pad) † | Esc / P freezes the sim. The pad Menu button is not wired in the tested build | tech |
| C3 | Controls reminder | D | pass | Bottom-right keys strip. Keyboard-only in the tested build † | tech |
| C4 | Difficulty choice (GAG basic) | R | not built | `content/design` has difficulty notes; no picker | design, ux |
| C5 | Detection-speed option (TLOU2 "reduced enemy perception") | R (D nice) | not built | The cleanest knob is the detection.json fill rate scaled by one setting. It must be part of the hashed config, because the sim is deterministic | design, tech |
| C6 | Game speed or slow motion (GAG basic) | N | not built | FixedStepper could run at 0.5x for presentation | tech |
| C7 | Caught and failed screens say why, and how to retry | D | pass | "A guard got hold of you. Press Enter or R" | — |
| C8 | Prompt explains a refusal ("Locked", "Get behind them") | D | pass | Prompt rows and toasts | — |
| C9 | Tutorial or first-time hints for crouch, light and cones | R | not built | — | ux, design |

### Photosensitivity (XAG 118, GAG basic)

| # | Item | Pri | Status | Notes and evidence | Owner |
|---|---|---|---|---|---|
| P1 | No full-screen flash | D | pass | Caught dims the screen (no white). Spotted has no flash in this build | — |
| P2 | Light flicker presets under the 3 Hz / 10 % rule | D | **needs measure** | `buzz`: a 37 Hz hum at amp 0.1 with a 3 Hz gate. `dying`: blink dips 0.08 s and 0.06 s apart. `screen`: noise rate 6, amp 0.18. Each covers a small pool, well under 20 % of the screen, so it is probably a pass. Run the Harding-style check on a recording, and freeze flicker under reduced motion (V14) | art (presets), tech |
| P3 | Planned spotted flash (STYLE.md: edge tint to 0.42 over 0.35 s, red) | R | not built, **risk** | It is a saturated-red edge band. It must not repeat more than 3 times a second (repeat spots are merged, which helps) and must not cover 20 % or more of the screen. Keep it single and add an off switch | art, tech |
| P4 | No high-contrast stripes over 20 % of the screen | D | pass | The floor grid is under 0.06 alpha | — |
| P5 | Photosensitivity notice in settings or credits | R | not built | — | ux |

## Must for the demo: fails

1. V1: dim HUD text and empty pips under contrast. Owners: tech, art.
2. V2: HUD text size 10-13 px. Owners: tech, ux.
3. M1 and C2: pad parity, including pad pause. Owner: tech († in progress).
4. H1 and H3: barks, guard approach and the alarm are audio only. A minimal fix is a one-line caption strip for barks and the alarm, with a `<` / `>` arrow. Owners: tech, ux, audio.
5. M3: hold-only crouch. A toggle option for the demo (one setting or URL flag) would cover it. Owners: tech (input), ux.
6. P2: measure the flicker. Owner: art and tech.
