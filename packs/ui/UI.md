# UI pack

Calm dark UI, low glow. Glow only for focus and alerts. UI reads a world view and sends commands (`sendCommand`); it never changes game state.

## Screens (v1)

| Id | Screen | Data it renders from | Status |
|---|---|---|---|
| boot | Title / continue / new game / profile | saves | later |
| level-select | Chapter tabs, 3 levels each, stars, lock state | campaign.json | later |
| briefing | Level name, objectives, difficulty pick | campaign.json | later |
| loadout | Gadget slots, unlocked gadget list, charges | gadgets.json + save | later |
| hud | In-game overlay | hud.json (objectives list, detection, gadgets, toasts) | mockup |
| pause | Resume, restart, loadout, settings, controls, quit | pause.json | mockup |
| results | Stars, score breakdown, next/retry/levels | results.json | mockup |
| fail | "Caught" panel, retry / loadout / quit (restart on failure) | strings | later |
| settings | Difficulty, audio, language, accessibility (text size, reduced motion) | settings.json | later |
| controls | Action list with current glyphs, rebind | input-map.json | later |
| editor | Tool palette, entity inspector, test-play, save/load map | assets JSON | later |
| editor-maps | Local map list (open, duplicate, delete) | local storage | later |
| credits | Static | strings | later |

## HUD elements

Objective list (done / active / locked + optional tag), detection state (icon + label + 3-pip meter), gadget slots (action glyph, icon, charge pips + count), interaction prompt (glyph + verb), toasts, floor indicator, timer. Later: alarm countdown, floor switcher, hit-flash, subtitle line for sound cues.

## Flow

```mermaid
flowchart LR
  boot --> level-select --> briefing --> loadout --> hud
  hud -->|pause| pause --> hud
  pause --> settings --> pause
  pause --> controls --> pause
  pause -->|restart| hud
  pause -->|quit| level-select
  hud -->|win| results
  hud -->|caught| fail -->|retry| hud
  results -->|next| briefing
  results -->|retry| hud
  results --> level-select
  boot --> settings
  boot --> editor-maps --> editor -->|test play| hud
```

Back (Esc / B) always goes one step up. Pause is reachable only from hud.

## Components (shared kit, `ui.js` + `ui.css`)

Button, Panel, ListRow, StarRow, GadgetSlot, Prompt (glyph + label), Toast, plus helpers: `icon(name)`, `glyph(action)`, `t(key, params)`, `focusNav()`, `sendCommand()`. Later additions follow the same shape: Tabs, Toggle, Slider, Select, Tooltip, Modal confirm.

## How it scales

- **Data, not code.** Screens are `render(data)`. Add a level, gadget, objective or menu item by editing JSON in `data/`. Rows reference text by key (`nameKey`, `labelKey`).
- **Strings.** All text in `data/strings.en.json` (flat key -> text, `{param}` interpolation, `fooKey` param translates a key). Missing key shows `⟦key⟧`. A new language is a new file `strings.<lang>.json` plus a locale switch in `loadData`.
- **Input prompts.** `data/input-map.json`: action -> `{kbd, pad}` label. `glyph(action)` emits both; CSS shows one by `<html data-input="kbd|pad">`, switched on last-used device (key/mouse vs gamepad). `?input=pad` forces it. Rebinding rewrites the map only.
- **Focus.** Every interactive element carries `data-focusable`; `focusNav` does geometric nearest-neighbour on arrow keys and gamepad d-pad/stick, A activates, B emits `ui:back`. Visible focus ring is a 2px outline plus soft ring. Disabled items stay focusable (`aria-disabled`).
- **Commands.** Activations call `sendCommand(type, arg)` (`ui.resume`, `level.restart`, `ui.open`). Host maps these to the game command queue.
- **Accessibility.** Text >= 14px, contrast checked against tokens (text on panel 14.6:1, dim 7.4:1), state never by colour alone (detection: icon + word + pips; objectives: check / circle / lock; score rows: check/cross + word; stars: fill vs outline + "2 of 3 stars"), `prefers-reduced-motion` honoured, roles/labels on dialogs and toasts.
