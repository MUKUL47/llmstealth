# Alarm tiers and lockdown (escalation clock)

Source: `game/packages/world-rules/src/facility.ts` and `components.ts` (FacilityConfig), `game/packages/npc/src/escalation.ts` (ESCALATION_SPEC), `game/packages/shell/src/hud.ts` (alarmStrip). Rulings: DESIGN.md "NPC round 2" and "Round 3 gameplay", "Gameplay round 3", "Round 3 UX" (2026-12-17).

## Tiers

| Tier | Lasts | Guards on route | Other effects |
|---|---|---|---|
| calm | until raised | lowest awareness calm | music by detection only |
| alert | 60 s, then decays to calm | lowest awareness wary (detection x1.5) | roll-call interval halves; docked drones take off; barks pitch +1.5 semitones |
| lockdown | 120 s, then decays to alert | lowest awareness searching (detection x2) | doors tagged `lockdown` close and lock; one guard posts at the exit nearest the player (`exit_post`); siren; barks +3 semitones |

## What raises a tier

One step each:
- Two separate spots (spots within 5 s merge into one).
- A body found.
- A missed radio roll call (`guard_missing`).
- An NPC raising the alarm (alarm panel, a camera operator confirming, a civilian reaching a phone).
- A captain or operator can go straight to lockdown.
- Two raises within one alert start a lockdown.

Half a step (`alarm_nudge`, critic round 3): counts as one spot towards the two-spot raise, never merged with a real spot.
- Every second counted notice (an observer reaching suspicious on the player; one per observer per 5 s).
- A reflex takedown (a takedown inside a guard's 0.4 s reaction beat).

Every change emits `alarm_level`; scoring, music and drones follow it. A lockdown start counts as one alarm for scoring. On lockdown end the doors it locked unlock.

## Teeth (critic round 3)

- Every level has one guaranteed lockdown action: the exit post. When lockdown starts (or a spotted player carries the objective), the nearest free guard posts at the exit nearest the player.
- The exit post overrides any director order that guard was on; another exit post does not override it.
- A run on a hard floor heard by a guard on a director order breaks that order: he goes to look.

## What the player sees (critic round 3)

An always-visible alarm strip: the tier word (CALM, ALERT, LOCKDOWN), a countdown to the next decay with a draining bar, and one line of what to do next, most urgent first: "<name> is after you: break his line of sight", "Doors locked, exits watched", "N guards searching", "They are looking. Stay out of sight". When spotted, a LAST SEEN mark shows where the chaser thinks the player is (from `suspect`). The planned facility clock (bible E1, from c1-l3) adds a strip with the next step ahead of time.

## 3D translation

Engine-agnostic as is. 3D needs: physical lockdown doors or shutters (animated close and lock), alarm lights (rotating beacons or strobes per zone), a siren with 3D positional speakers, a HUD tier strip with its countdown, and a world-space last-known-position marker. The planned facility clock is data-driven and shows its next step on the HUD in either view.
