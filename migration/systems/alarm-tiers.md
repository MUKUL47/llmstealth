# Alarm tiers and lockdown (escalation clock)

Source: `game/packages/world-rules/src/facility.ts` and `components.ts` (FacilityConfig), `game/packages/npc/src/escalation.ts`. Ruling: DESIGN.md "NPC round 2" (2026-12-17).

## Tiers

| Tier | Lasts | Guards on route | Other effects |
|---|---|---|---|
| calm | until raised | lowest awareness calm | music by detection only |
| alert | 60 s, then decays to calm | lowest awareness wary (detection x1.5) | check-in interval halves; docked drones take off; barks pitch +1.5 semitones |
| lockdown | 120 s, then decays to alert | lowest awareness searching (detection x2) | doors tagged `lockdown` close and lock; one guard posts at the exit nearest the player; siren; barks +3 semitones |

## What raises a tier (one step each)

- Two separate spots (spots within 5 s merge into one).
- A body found.
- A missed radio check-in (`guard_missing`).
- An NPC raising the alarm (alarm panel, a camera operator confirming, a civilian reaching a phone).
- A captain or operator can go straight to lockdown.
- Two raises within one alert start a lockdown.

Every change emits `alarm_level`; scoring, music and drones follow it. A lockdown start counts as one alarm for scoring. On lockdown end the doors it locked unlock.

## 3D translation

Engine-agnostic as is. 3D needs: physical lockdown doors or shutters (animated close and lock), alarm lights (rotating beacons or strobes per zone), a siren with 3D positional speakers, and a HUD tier indicator. Planned chapter 3 adds a visible "security clock" with known steps (c3-l3).
