// Crouch, run and sneak in toggle mode (shell settings access.*Mode): a fresh press flips the state, and turning one
// on turns off the ones it cannot be combined with. Hold mode never reaches here; the bindings carry those keys.
export interface GaitToggles {
  run: boolean;
  crouch: boolean;
  sneak: boolean;
}

export function pressToggles(on: GaitToggles, toggle: GaitToggles, fresh: GaitToggles): GaitToggles {
  const s = { ...on };
  if (toggle.run && fresh.run) {
    s.run = !s.run;
    if (s.run) s.crouch = false;
  }
  if (toggle.crouch && fresh.crouch) {
    s.crouch = !s.crouch;
    if (s.crouch) (s.run = false), (s.sneak = false);
  }
  if (toggle.sneak && fresh.sneak) {
    s.sneak = !s.sneak;
    if (s.sneak) (s.run = false), (s.crouch = false);
  }
  return s;
}
