// The facility clock's HUD strip (E1): facility time and the next labelled steps, e.g.
// "03:51 · Roll call 03:51:30 · Shift change 03:55". Pure, so it is tested without a DOM.

export interface ClockStripInput {
  // Facility seconds since midnight now.
  now: number;
  // Soonest first, already cut to the level's hud.show.
  upcoming: ReadonlyArray<{ step: string; label: string; at: number; warn: boolean }>;
}

export interface ClockStripView {
  time: string;
  items: Array<{ step: string; text: string; at: string; warn: boolean }>;
  // Any item inside its warning lead: the strip pulses.
  warn: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");

// "03:55" on the minute, "03:51:30" otherwise.
export function facilityClockText(seconds: number, withSeconds = false): string {
  const s = ((Math.trunc(seconds) % 86400) + 86400) % 86400;
  const hm = `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}`;
  return withSeconds || s % 60 !== 0 ? `${hm}:${pad(s % 60)}` : hm;
}

// `text` resolves a label key to words; a missing key shows as written.
// The strip is one HUD text group (UI-25 budget): the time plus at most this many steps.
export const CLOCK_STRIP_MAX_STEPS = 3;

export function clockStrip(input: ClockStripInput, text: (key: string) => string = (k) => k): ClockStripView {
  const items = input.upcoming.slice(0, CLOCK_STRIP_MAX_STEPS).map((u) => ({ step: u.step, text: text(u.label), at: facilityClockText(u.at), warn: u.warn }));
  return { time: facilityClockText(input.now - (input.now % 60)), items, warn: items.some((i) => i.warn) };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function clockStripHtml(v: ClockStripView): string {
  const items = v.items.map((i) => `<span class="step${i.warn ? " warn" : ""}">${esc(i.text)} <b>${i.at}</b></span>`).join('<span class="sep"> · </span>');
  return `<span class="now">${v.time}</span>${items ? `<span class="sep"> · </span>${items}` : ""}`;
}
