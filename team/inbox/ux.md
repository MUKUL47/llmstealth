# Inbox: ux

## Open
- [2026-12-16] owner: gamepad prompts use neutral shapes, not Xbox letters.
- [2026-12-16] from design: Stars are yes/no goals, not score thresholds; remove starThresholds from the results mockup. Show finish star plus 2 goal rows (check or cross plus a word). Score rows need id, met, points, max; penalties as a separate negative group; "optional x count"; difficulty multiplier as a labelled line before the total; show counters (spots, alarms, bodies found, civilians harmed, time vs par, optionals done/total). Briefing shows the same 2 star goals. HUD shows live timer, spot count, alarm count. (needs answer: no) Source: content/design/SCORING.md.
- [2026-12-16] relay: Token names do not match. Art (packs/art/tokens.css) uses --c-*, --line-*, --glow-* (e.g. --glow-global, --c-role-player); UI draft (packs/ui/tokens.draft.css) uses --c-bg-0, --c-accent, --sp-*, --fs-*, --glow-0. Two names collide with different values: --c-text-dim (art #4a5568, ui #a1adc2) and --glow-alert (art number 1, ui box-shadow string). An alias layer is needed. (source: packs/art/tokens.css and packs/ui/tokens.draft.css)
- [2026-12-16] relay: Yes, the art pack supplies icons. (source: team/TEAM.md#Roles, art row: tokens, icons, states, effects). Note: packs/art/icons holds world icons only (door, guard, cabinet); UI glyphs (pause, check, star) are not there yet.

## Done
