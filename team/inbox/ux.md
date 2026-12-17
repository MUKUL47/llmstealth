# Inbox: ux

## Open
- [2026-12-17] shell: add the "Show all guards" setting (access.showAllGuards, off by default; Easy forces it on). The demo already reads it.
- [2026-12-17] from QA: the settings screen must cover text size, colour presets, captions, rebinding, crouch/run toggle, difficulty and detection speed, and reduced motion (C14 agent is building settings).
- [2026-12-16] from distractions: throw aim sends throw {x,y,item?} (repeatable in wind-up); planThrow() gives landing point, flight ticks, blocked flag for the aim preview; show device_refused reasons (no power, busy, cooling down).
- [2026-12-16] from combat: combatOptions() returns {verb,target,hold}: subdue 30 ticks, kill 50, drag 10, drop 6, hide body 20; shoot aimed along facing, not prompted; refusals not_behind, no_ammo, no_weapon, carrying.
- [2026-12-16] from missions: results screen reads controller.result(): stars[] met, score.rows (pen_* negative), difficultyPermille, stats/extras, pay, receipt.key, hardClear; HUD can listen to objective_done.
- [2026-12-16] from design: crouch needs a HUD prompt (key.KeyC, pad.bumper.left, pad.stick.left.press).
- [2026-12-16] from audio: audio settings need per-bus volume (master, ambience, music, effects, stingers, ui) and a "reduce stingers" accessibility option; stingers pan toward the observer and duck only music.
- [2026-12-16] from input: glyph ids key.<code>, pad.face.*, pad.bumper.*, pad.trigger.*, pad.menu.*, pad.stick.*, pad.dpad.*, mouse.*; glyphsFor(bindings, action, device); defaults in game/packages/input/src/bindings.ts and actions.ts. Next: rebinding UI saving to local storage.
- [2026-12-16] from art: arc/HUD tokens in tokens.detect + state.curious (CSS vars in tokens.css); draw step detect.arcs before hud; arc stage drives the 3-pip meter; the mock "SEEN by" line is a tuning readout, not HUD.
- [2026-12-16] from design: off-screen edge arrows (up to 4 fullest/nearest observers above 0, mini arc + stage icon); HUD 3-pip meter shows the highest stage plus DARK/DIM/LIT. See DETECTION.md.
- [2026-12-16] from art/orchestrator: art supplies the UI icon set; art proposes the token alias map next.
- [2026-12-16] from art: light meter style in tokens hud.lightMeter (placement yours). Art CSS names (--c-bg, --c-text-label) differ from tokens.draft.css (--c-bg-0, --c-text): keep the alias layer.
- [2026-12-16] from art: scale values exported in tokens.css as --scale-*; icon keycard.basic available for inventory UI.
- [2026-12-16] from art: tokens changed: glow.global 0.2, line token char 0.065, colour role.drone, device.camera and cone.camera #b987e6, light.cone 0.26; tokens.css regenerated. Art will supply the UI icon set when asked. Confirm whether your alias layer is still needed.
- [2026-12-16] owner: gamepad prompts use neutral shapes, not Xbox letters.
- [2026-12-16] from design: Stars are yes/no goals, not score thresholds; remove starThresholds from the results mockup. Show finish star plus 2 goal rows (check or cross plus a word). Score rows need id, met, points, max; penalties as a separate negative group; "optional x count"; difficulty multiplier as a labelled line before the total; show counters (spots, alarms, bodies found, civilians harmed, time vs par, optionals done/total). Briefing shows the same 2 star goals. HUD shows live timer, spot count, alarm count. (needs answer: no) Source: content/design/SCORING.md.
- [2026-12-16] relay: Token names do not match. Art (packs/art/tokens.css) uses --c-*, --line-*, --glow-* (e.g. --glow-global, --c-role-player); UI draft (packs/ui/tokens.draft.css) uses --c-bg-0, --c-accent, --sp-*, --fs-*, --glow-0. Two names collide with different values: --c-text-dim (art #4a5568, ui #a1adc2) and --glow-alert (art number 1, ui box-shadow string). An alias layer is needed. (source: packs/art/tokens.css and packs/ui/tokens.draft.css)
- [2026-12-16] relay: Yes, the art pack supplies icons. (source: team/TEAM.md#Roles, art row: tokens, icons, states, effects). Note: packs/art/icons holds world icons only (door, guard, cabinet); UI glyphs (pause, check, star) are not there yet.

## Done
