# Sounds v1

`[x]` = in the first slice (recipe exists). Event column: game event that should trigger it (`~` = proposed, not emitted by the sim yet). Ids are `group.name`; a surface or variant is a new id (`footstep.walk.carpet`), not a code branch.

## Recipe format (`sounds/<id>.json`)

A range is a number or `[min, max]`; the engine draws a new value on every play, which is why steps never repeat.

```
{ id, category: ui|foley|gadget|alert|ambience, tags: [...], description,
  bus?            // default from category: ui->ui, ambience->ambience, rest->sfx
  gain?, pitchSemis?, cooldown? (s), maxVoices?, spatial? (false | {ref,max}),
  layers: [ {
    type: "osc" | "noise",
    wave: sine|square|sawtooth|triangle      // osc
    noise: white|pink|brown                  // noise
    freq, freqEnd?, curve?: exp|lin          // osc; freqEnd = sweep over the layer length
    detune? (cents), fm?: {ratio, depth(Hz)},
    env: {a, d, s (0..1 sustain level), hold, r},  gain, delay, pan,
    repeat?: {count, interval, decay},       // rattles, ticks; every repeat re-draws randoms
    am?: {rate, depth},                      // LFO on volume: scrapes, rattles
    filter?: {type, freq, freqEnd?, q} | [up to 4]
  } ] }
```

Music voices (`music/<id>.json`) use the same layers with `freq: "note"` and `env.hold: "dur"`.

## Foley: movement
- [x] footstep.walk (foley) - soft step on a hard floor. Event `footstep` mode=walk
- [x] footstep.crouch (foley) - very soft, muffled. mode=crouch
- [x] footstep.run (foley) - harder, quicker. mode=run
- [ ] footstep.walk.carpet / .metal / .tile (foley) - surface variants
- [ ] footstep.guard (foley) - heavier boots, lower pitch
- [ ] vault.climb, ladder.step, vent.crawl, vent.open (foley) - level traversal
- [ ] stairs.step (foley)

## Foley: interaction
- [x] door.open (foley) - latch + hinge creak. `door_opened`
- [ ] door.close (foley) - `~door_closed`
- [x] door.locked (foley) - handle rattle. `door_locked`
- [ ] door.unlock (foley) - key/lockpick success click
- [ ] door.slam (foley) - loud, alerts nearby
- [x] cabinet.hide (foley) - metal locker pulled shut. `~cabinet_hide`
- [ ] cabinet.exit, cabinet.search (foley) - guard searches cabinet (`cabinet_searched`)
- [ ] switch.flip, lights.off (`lights_off`), power.out (`power_out`), keypad.press, keypad.ok, keypad.deny, keycard.swipe, safe.open (foley/gadget)
- [ ] item.pickup, item.drop, loot.take (foley)

## Foley: bodies and combat
- [x] takedown.thud (foley) - heavy muffled impact. `kill`, `~takedown`
- [x] body.drag (foley) - scrape; retrigger while dragging. `~body_drag`
- [ ] body.drop, body.hide (foley) - `body_hidden`
- [ ] takedown.choke, struggle (foley) - `noise` kind=struggle
- [ ] punch.hit, melee.swing, melee.hit (foley)
- [ ] gun.silenced, gun.loud, gun.empty, bullet.impact, shell.drop (gadget)
- [ ] guard.fall, guard.groan (foley, no voice: soft thump / breath noise only)

## Gadgets
- [x] lockpick.tick (gadget) - one pin click, played repeatedly. `~lockpick_tick`
- [ ] lockpick.success, lockpick.fail, lockpick.snap (gadget)
- [ ] dart.fire, dart.hit (gadget) - sleep dart
- [ ] taser.zap, taser.charge (gadget)
- [ ] smoke.throw, smoke.burst, smoke.hiss (gadget)
- [ ] emp.charge, emp.burst, device.shutdown, device.reboot (gadget)
- [ ] noise.throw, noise.maker (gadget) - thrown object lands, decoy beep
- [ ] radio.static, radio.click, radio.jam (gadget)
- [ ] camera.door.place, jammer.on, jammer.off (gadget)
- [ ] drone.hum, drone.whir, dog.bark.alert, dog.growl (gadget/alert; dog = synthesised noise bark, no samples)

## Alerts and state
- [x] blip.suspicious (alert) - rising two-note "?". `state` to=suspicious
- [x] sting.alert (alert) - dissonant hit "!". `state` to=alert
- [ ] blip.investigate (alert) - guard reaches the spot (`arrived`)
- [ ] blip.lost (alert) - guard gives up (`lost_sight`), descending
- [ ] sting.caught (alert) - `caught`
- [ ] sting.body_found (alert) - `body_found`
- [ ] camera.spot, camera.pan.loop (alert) - camera sees player / servo whirr
- [ ] alarm.loop, alarm.stop, alarm.siren.far (alert)
- [ ] guard.call (alert) - radio chirp (`call`)
- [ ] objective.done, level.complete, level.fail, star.earn (alert/ui)

## UI
- [x] ui.click (ui)
- [ ] ui.hover, ui.back, ui.confirm, ui.deny, ui.toggle, ui.slider.tick
- [ ] ui.loadout.equip, ui.loadout.remove, ui.menu.open, ui.menu.close
- [ ] ui.pause, ui.unpause, ui.star.1/2/3, ui.chapter.unlock, ui.save

## Ambience (loops, ambience bus)
- [ ] amb.facility.hum (low room tone), amb.vent.air, amb.fluorescent.buzz
- [ ] amb.server.room, amb.office.quiet, amb.warehouse.echo, amb.rooftop.wind, amb.lobby.crowd (crowds: filtered noise murmur)
- [ ] amb.power.out (muffled, replaces hum)

## Music (`music/*.json`, driven by tension 0..1)
- [x] stealth.main - calm pad + pluck, suspicious heartbeat + ticks, alert bass + kick, chase arp + snare
- [ ] menu.theme, level.complete.jingle, level.fail.jingle, chapter.briefing (spy-story calm), per-chapter variants of stealth.main (other root/scale/progression)
