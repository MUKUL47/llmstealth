# Contextual action prompts

When the player is near a thing and facing it, a small card appears next to it. The card names the thing and lists what the player can do to it, each with its button. Playable mock: `prompts/index.html`. Screenshots: `prompts/shots/`. Verb data: `data/verbs.json`.

## When a prompt shows

- **Target rule (same as `game/packages/actions/src/interact.ts`):** an interactable (or an NPC, for takedowns) is a candidate when it is within its `interactable.range` and within ±60° of the player's facing (`facingCos` 500), or the player stands on it. The nearest faced candidate wins; ties go to the lower entity id.
- **Second target:** if another candidate is in reach (faced or not), it gets a faint marker: a small amber ring at 50% opacity, no glyph, no text. Only the faced target takes input, so the player turns to switch. The marker hides while an action runs, while the radial is open and while a reader is open.
- **Object highlight:** the faced target gets four amber corner brackets in the world (2 px, no glow). The card and the brackets appear and disappear together.
- **No prompt** when nothing is in reach, while a reader or menu is open, or when the target offers no verbs in its current state (a taken keycard, a body already hidden).

## Card layout

```
 DOOR  locked              <- object name (amber caps) + state word (dim)
 [E]  Unlock               <- primary verb
 [R]  Peek          HOLD   <- secondary verb, tag for hold / long verbs
 (lock) Lock               <- disabled: lock icon, no button
        Needs manager keycard
```

- Rows in this order: primary, secondary, verbs on their own buttons (kill, shoot), "Hold [R]: n more" when there is a radial, disabled verbs, then a state row when needed ("Release [E]: drop body").
- **Primary** = the `interact` action (E / bottom face). **Secondary** = a new `interactAlt` action (R / right face). Both are free in the current bindings; the brief's F / left face are already gadget / takedown.
- **Verbs with their own action** keep it whatever else is on the card: kill on `takedown` (Space / left face), shoot on `gadget` (F / top face). Muscle memory for lethal verbs never moves.
- **Enabled first.** Slots go to enabled verbs only, in the asset's `actions` order. A disabled verb never holds a button, so a button on the card always does something. Disabled verbs list underneath, greyed, with a lock icon and the reason ("Needs manager keycard", "Get behind them", "They have seen you").
- **Hiding rule for disabled verbs:** show a disabled verb only when the player can fix the reason in this level (find a key, move behind, close the door first). Reasons the player cannot fix (no sidearm in the loadout) hide the verb.
- **Tags:** `HOLD` for hold verbs (`TAP` in toggle mode), the time ("3.0 s") for tap verbs of 30 ticks or more, nothing otherwise.
- **State labels:** a verb can show a state-dependent label (`toggle` shows "Lights off" or "Lights on").
- **Size:** 15 px text at 100%; settings 100 / 125 / 150%. Padding 12 px or more, radius 10, panel `#11161f` at 95%, 1 px `#2c364a` border, a small caret pointing at the object.

## Three or more verbs: radial

- With 3+ enabled verbs on the shared buttons, the card shows the primary, the first tap verb of the rest on R, and "Hold [R]: n more".
- Tap R (under 5 ticks, 250 ms) runs the R verb. Hold R past 5 ticks opens a radial with every shared verb, placed where the card was (so it is off the player too).
- Pick with WASD / stick direction or number keys 1-n; release R to use; release with nothing picked, or Esc, cancels. The player stops moving while the radial is open. The game does not pause (stealth keeps its pressure).
- Picking a **tap** verb runs it. Picking a **hold** verb (peek) makes it the primary for this target: the card then shows it on E, and the player holds E. The pick is forgotten when the target changes.
- Radial items: 76 px minimum width, 8 x 12 px padding, picked item amber border plus a 1.06 scale (no scale with reduced motion).

## Timed and hold verbs

- Every verb has `ticks` (20 Hz): how long it runs once started. Ticks > 0 show a **hold ring**: 16 segments around the button glyph, filled clockwise from 12 o'clock by opacity only. Amber for normal verbs, alert red for danger verbs. Wide keycaps (Space) get the ring stretched sideways.
- **Tap verbs** (open, take, hack): a press starts them; moving or leaving reach cancels.
- **Hold verbs** (subdue, kill, shoot): the button must stay down until the ring is full; releasing early cancels and nothing happens.
- **Continuous verbs** (peek, drag): last while the button is held, no ring.
- While a verb runs, the other rows dim to 40% (they cannot be used anyway).
- **A held button is skipped.** While a continuous verb holds a button (dragging a body holds E), the next target's first verb moves to R. Example: dragging a body to a cabinet shows "[R] Hide body" and "Release [E]: drop body".

## Danger and non-lethal

- Non-lethal is the default: subdue sits on E, the first row.
- Danger verbs (kill, shoot): alert red label, keycap border and tag, always hold (even when the action would be short), and never in the radial.
- Takedowns need the target unaware and the player behind it (more than about 100° off its facing). Otherwise subdue and kill show greyed with the reason.

## Placement

- Four spots around the faced object: right, top, left, bottom (in that preference order), 14 px from its outline.
- Each spot is scored: moved to fit inside the screen (12 px margin, below the top bar), overlap with the player, overlap with the object itself, and points of the card inside the nearest guard's vision cone (5 x 3 sample points, heavy cost). The lowest score wins.
- The current side gets a bonus, so the card does not jump between sides as the player walks. Near a screen edge it flips to the opposite side on its own.
- The caret moves along the card edge to keep pointing at the object.

## Glyphs

- Glyphs come from the binding: `glyphsFor(bindings, action, device)` and the glyph ids in `game/packages/input/src/bindings.ts` (`key.<code>`, `pad.face.*`, `pad.menu.*`, `pad.stick.*`).
- **Keyboard:** a keycap with the key's label (E, R, Space). **Pad:** neutral shapes only, no console letters or symbols. Face buttons are a diamond of four dots with the used one filled; the menu button is a pill with one filled end; the stick is a ring with a centre dot.
- The set follows the last device used (any key or mouse = keys; any pad button or stick past the dead zone = pad). Tab / pad back cycles auto, keys, pad (the mock keeps this for testing; in the game it is a setting).

## Accessibility

- Contrast on the card panel: text 15.3:1, dim 8.0:1, disabled 6.2:1, amber 9.2:1, alert 5.4:1. Disabled and danger states are never colour only: lock icon plus reason; red plus `HOLD` tag.
- Prompt size 100 / 125 / 150%.
- Hold actions: **hold** (default) or **toggle**: in toggle mode a tap starts a hold verb and a second tap (or moving) stops it; drag becomes tap to grab, tap to drop.
- Reduce motion (setting, or the system setting): no fades, no radial scale; the hold ring still fills because it carries information.
- Only transform and opacity animate.
- The card is a polite live region so a screen reader reads the target and its first verb.

## Mock controls (`prompts/index.html`)

WASD / arrows / left stick move and face. E, R, Space, F (pad bottom, right, left, top) act. Tab / pad back cycles glyphs. H hold or toggle, M reduce motion, = prompt size, G sidearm, Backspace reset. The room: locked door (key on the desk, or hack the terminal), light switch, hiding cabinet, keycard, note, terminal with 3 verbs, and a guard who can be subdued or killed from behind, then dragged and hidden in the cabinet.

## What the game must expose (to tech)

1. `refreshPrompt` today gives one `promptVerb` (the target's first action). The UI needs **all offered verbs** with state: `{ verb, enabled, reason?, params? }[]` (reason ids in `verbs.json` `reasons`, params like `{ item: "manager keycard" }`), plus a state word for the card (`locked`, `out cold`).
2. A new **`interactAlt`** action (proposed default: KeyR, pad 1 = right face), sent as `interact` with `{ verb }` from the UI's slot assignment, or as its own command.
3. **Hold progress:** the running action's verb, ticks done and total (the `ActorAction` slot), and whether it is a hold verb. A release of the hold button must cancel it in the sim.
4. **Continuous verbs** (peek, drag) that run until released, and a way to know which button they hold.
5. The **second candidate** in reach (id only) for the faint marker.
6. NPC targets for subdue / kill / shoot / drag in the same target search (C11), with the "behind and unaware" check giving the disabled reason.
7. Per-verb `ticks` from `verbs.json` into `ActionsConfig.interact.ticks`.
