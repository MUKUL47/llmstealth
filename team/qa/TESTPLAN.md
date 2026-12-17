# Manual test plan: harbour-4 demo ("Carbon Copy")

QA lead, 2026-12-17. For the owner and testers, run once per demo build.

## Setup

1. Build and serve the demo:
   `source ~/.nvm/nvm.sh && nvm use 22 && cd ~/mukul/llm-stealth/game && pnpm build`, then serve `apps/web/dist` on 127.0.0.1 and open `/demo.html`.
2. Add `?seed=N` for another seed.
3. `?harness` exposes `window.__demo`: `place`, `pos`, `freeze`, `prompt`, `ended`, `restart`.
4. Play once on keyboard and mouse, once on keyboard only, and once on a gamepad (press any pad button first: browsers hide pads until then).
5. One run with OS "reduce motion" on, and one muted.

**Map layout.** The player starts in the west of the open plan.
- `guard-post`: a desk guard in the east of the open plan, facing west.
- `guard-patrol`: walks the corridor and hall.
- `civ-break`: a civilian in the break room.
- The keycard is on a desk. The manager door is locked.
- The stub book is in the manager office. The exit is the fire stair, south-east.

**Columns.**
- Pri: D = must work for the demo, R = before release.
- Auto: what already checks it. Only core mechanics are tested (owner rule); feel and look are judged by the owner.
  - `bots` = `packages/bots/test/bots.test.ts`
  - `play` = `headless/test/play-harbour4.test.ts`
  - `map` = `headless/test/harbour-4.test.ts`
  - other test files are named by package
  - "—" = manual only

## 1. Movement and stance

| # | Do | Expect | Pri | Auto |
|---|---|---|---|---|
| 1.1 | WASD, then arrows | Moves in 8 directions; a diagonal is no faster than straight; opposite keys cancel | D | input (keyboard), actions (move) |
| 1.2 | Walk into walls, desks and door frames | Stops, slides along, never passes through or gets stuck on a corner | D | gameplay-base collision, actions (collides) |
| 1.3 | Hold Shift | Runs; noise rings are bigger; loud footsteps | D | input (gait), senses hearing (running heard) |
| 1.4 | Hold C | Crouches, slower; the player mark dims in the dark; no rings | D | input, actions (crouch), senses (crouch silent) |
| 1.5 | C + Shift | Crouch wins, no run | D | input |
| 1.6 | Release C standing still | Stands up | D | actions |
| 1.7 | Pad left stick at half tilt, then full | Half sneaks, full walks; the stick deadzone stops drift; d-pad wins over the stick | D † | input (gamepad) |
| 1.8 | Turn and face: mouse on keyboard, right stick on pad † | The player faces the cursor or stick; the interact target follows facing | D † | actions (face action) |
| 1.9 | Walk across carpet, tile, server floor and stairs | Footsteps change by surface | R | audio (footsteps surface) |

## 2. Interactions

| # | Do | Expect | Pri | Auto |
|---|---|---|---|---|
| 2.1 | Face a closed door, press E | The prompt shows "Door / E Open"; the door opens with a swing; E again closes | D | world-rules (open/close) |
| 2.2 | Close a door while standing in it | Refused; closes once you step out | D | world-rules |
| 2.3 | Manager door without the keycard | Prompt "Open · Locked" greyed; toast "Locked. It needs a keycard." and a rattle | D | play (stays locked), world-rules |
| 2.4 | Pick up the keycard (E) | Toast "Took: manager's keycard"; the manager door now offers Unlock and opens in one press | D | play, world-rules |
| 2.5 | Read a note or the terminal (E) | Progress bar on the prompt; the optional objective strikes through on the terminal | D | missions (optional interact) |
| 2.6 | Take the stub book | Toast; objective list moves to "escape"; music ducks | D | play, missions (steal then escape) |
| 2.7 | Exit without the book | `exit.denied`; no win | D | missions, world-rules (exit needs item) |
| 2.8 | Hide in a cabinet (E), step out (E) | Player hidden (no mark, muffled sound); out on the same spot; a guard looking straight at it does not see you | D | world-rules (hide) |
| 2.9 | Flip the light switch | The room's lamps go off; the LIGHT meter reads DARK there | D | world-rules (switch), distractions (lights) |
| 2.10 | Move during an interact | The interact is cancelled | D | actions (moving interrupts) |

## 3. Distractions

| # | Do | Expect | Pri | Auto |
|---|---|---|---|---|
| 3.1 | F (keyboard) at the mouse; pad gadget button † | The coin flies (no mouse: 3 tiles ahead); it lands with a ring and a sound; a wall stops it short | D | distractions (throwing) |
| 3.2 | Throw near the desk guard | The guard walks to it, pockets it (toast), returns to its post | D | play (coin pocket) |
| 3.3 | Throw with no coin | Toast "No coin left..." | D | distractions (refused) |
| 3.4 | Pick a landed coin back up | Taken | D | distractions |
| 3.5 | Same throw twice quickly | The second one interests guards less (repeat) | R | distractions (repeat) |

## 4. Detection

| # | Do | Expect | Pri | Auto |
|---|---|---|---|---|
| 4.1 | Stand in the desk guard's cone in the light | The ring fills; glyphs `?` outline (curious), `?` solid (suspicious), `!` outline (alerting), `!` solid (spotted); HUD word and 0-3 pips match; the cone turns red at spotted | D | senses (meter rules), client detect-view (HUD follows stage); look: manual |
| 4.2 | Step out of the cone before full | The meter holds, then drains; `sting.lost` | D | senses, detect-view (hold then drain) |
| 4.3 | Crouch behind a desk in the guard's view | Hidden from the guard (no fill) | D | senses (stance and vantage) |
| 4.4 | Same in a dark tile | Fills slower or not at all; LIGHT DARK | D | senses (light level) |
| 4.5 | Guard off screen while detecting you | Edge ring + glyph + arrow pointing to it | D | — |
| 4.6 | Run behind a guard | It hears you (ring reaches it) and turns to look | D | senses hearing |
| 4.7 | Stay spotted | The guard chases and catches; a short grab, then the Caught card; Enter / R / pad restarts | D | play (spotted then caught), npc with-senses |
| 4.8 | Colour-blind pass: view with a deutan filter | Stage still readable by glyph / word / pips; see ACCESSIBILITY.md V5 for the cone | R | — |

## 5. Take-downs and bodies

| # | Do | Expect | Pri | Auto |
|---|---|---|---|---|
| 5.1 | Approach a guard from behind, hold E | "Subdue (hold)" with a progress bar; after 1.5 s the guard is KO | D | combat (subdue from behind) |
| 5.2 | Try from the front | Refused; toast "Get behind them" | D | combat (refused) |
| 5.3 | Release E early, or the guard turns mid-hold | Cancelled, no KO | D | combat (breaks if target turns); release cancel: manual |
| 5.4 | R on a subdue prompt | Kill (hold, longer); non-lethal star lost | D | combat (kill), missions (non-lethal star) |
| 5.5 | Drag the body, drop it in the open, hide it in a cabinet | Slower while dragging; a hidden body never wakes; one in the open wakes later | D | combat (bodies) |
| 5.6 | Leave a body where a guard walks | Body found, alarm | R | world-rules (bodies) |

## 6. Mission flow and screens

| # | Do | Expect | Pri | Auto |
|---|---|---|---|---|
| 6.1 | Full stealth run (keycard, book, stair) | Mission complete card: stars, objectives with check or cross, time, spots, score; Enter replays | D | play (wins unseen), bots (keycard, exit) |
| 6.2 | Win after being spotted once | Ghost star lost; spots = 1 (spots within 5 s merge) | D | missions (ghost star, merge) |
| 6.3 | Esc / P mid-move; pad Menu † | Clock stops, Paused card; Esc resumes, no input lost | D | — |
| 6.4 | M | "Sound off / on" toast | D | — |
| 6.5 | Restart many times | Same start each time; no doubled sound or doubled events | D | play (same script, same hash), determinism |
| 6.6 | Leave the tab and come back | Sound suspends and resumes; the sim does not leap | R | — |

## 7. Sound (listen, owner judges the feel)

| # | Do | Expect | Pri | Auto |
|---|---|---|---|---|
| 7.1 | Walk from the west desks to the server room | Tube hum, then the server hum a semitone up; ambience changes by room | R | audio (mapping table) |
| 7.2 | Get to each stage | One stinger per stage, panned to the guard, never two within 1.5 s | D | audio (stingers) |
| 7.3 | Get caught | Clash stinger; music pinned, then stops | D | audio (caught) |

## 8. Accessibility smoke (details in ACCESSIBILITY.md)

| # | Do | Expect | Pri | Auto |
|---|---|---|---|---|
| 8.1 | OS reduced motion on | No breathing or ping on interactables, no detection pulse. Flicker still runs (known fail) | D | — |
| 8.2 | Play muted | Every danger has a visual. Known gaps: barks, guard footsteps, alarm | D | — |
| 8.3 | Play the whole demo on a pad only † | No keyboard needed, including restart and pause | D | — |
| 8.4 | Play keyboard only, no mouse | Coin throws ahead of facing; everything else works | D | — |
| 8.5 | 1280x720 and 1920x1080 windows; browser zoom 150 % | HUD panels do not overlap the detection HUD, the prompt card stays on screen | D | — |

## What the automated side already covers

**Covered.** `pnpm test` covers collision, movement, stance, input mapping (keys, pad, rebinding), interact targeting and cancelling, door, lock, hide, switch and exit rules, the detection meter, light, line of sight and hearing, distractions and devices, take-downs and bodies, mission scoring and stars, the audio director rules (no sim writes), map validity and reachability for harbour-4 and harbour-full, and determinism hashes.

**Bots.** `pnpm bots` (packages/bots) plays rooms and maps in several styles: it reaches the exit, fetches a keycard before a locked objective, and the ghost style waits for a guard to pass. Soak runs count wins, catches and heat per map against targets.

**Not covered by any test, so manual only:**
- the browser demo glue: `apps/web/src/demo.ts` prompts, hold-release cancel, pause, mute, restart, toasts and screens
- pad buttons in the demo
- rendering and readability
- off-screen arrows
- sound feel
- accessibility

The feel, look and accessibility items stay manual by the owner's rule.
