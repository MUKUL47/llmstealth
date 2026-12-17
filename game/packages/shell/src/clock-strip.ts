// The facility clock's HUD strip (E1): facility time and the next labelled steps, e.g.
// "03:51:20 · Roll call 03:51:30 · Shift change 03:55". Pure, so it is tested without a DOM.

export interface ClockStripItemInput {
  step: string;
  label: string;
  // Facility seconds since midnight of the firing.
  at: number;
  warn: boolean;
  // Real seconds until it fires; the first item counts down inside COUNTDOWN_SECONDS (U4-7 / UI4-4).
  inSeconds?: number;
  // The step's consequence is already in place (a vault opened early): struck through with this word (U4-4).
  done?: string;
  // What it costs now ("1 won't answer" on a roll call with a guard down, U4-10).
  cost?: string;
}

export interface ClockStripInput {
  // Facility seconds since midnight now.
  now: number;
  // Soonest first, already cut to how many the HUD shows.
  upcoming: ReadonlyArray<ClockStripItemInput>;
  // States a fired step left behind ("Ramp shut"), shown until the run ends.
  chips?: readonly string[];
  // A step that just fired ("04:00 · Vault open"), for its 2 s stamp (UI4-5).
  stamp?: string | null;
}

export interface ClockStripView {
  // HH:MM, for labels such as the checkpoint's.
  time: string;
  // HH:MM:SS, the strip's own card: the steps carry seconds, so the card must too (U4-7).
  clock: string;
  items: Array<{ step: string; text: string; at: string; warn: boolean; countdown: string | null; done: string | null; cost: string | null }>;
  chips: string[];
  stamp: string | null;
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

// "0:08" real seconds, rounded up so it never reads 0:00 before the step fires.
export const countdownText = (seconds: number): string => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
};

// `text` resolves a label key to words; a missing key shows as written.
// The strip is one HUD text group (UI-25 budget): the time plus at most this many steps. 4 so a level can keep the
// vault and the van on the card from the start (critic round 4 L4-12).
export const CLOCK_STRIP_MAX_STEPS = 4;
// Real seconds before the first step at which it starts counting down.
export const COUNTDOWN_SECONDS = 30;

export function clockStrip(input: ClockStripInput, text: (key: string) => string = (k) => k): ClockStripView {
  const items = input.upcoming.slice(0, CLOCK_STRIP_MAX_STEPS).map((u, i) => ({
    step: u.step,
    text: text(u.label),
    at: facilityClockText(u.at),
    warn: u.warn && !u.done,
    countdown: i === 0 && !u.done && u.inSeconds !== undefined && u.inSeconds <= COUNTDOWN_SECONDS ? countdownText(u.inSeconds) : null,
    done: u.done ?? null,
    cost: u.cost ?? null,
  }));
  return {
    time: facilityClockText(input.now - (input.now % 60)),
    clock: facilityClockText(input.now, true),
    items,
    chips: [...(input.chips ?? [])],
    stamp: input.stamp ?? null,
    warn: items.some((i) => i.warn),
  };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function clockStripHtml(v: ClockStripView): string {
  const items = v.items
    .map((i) => {
      const cls = ["step", i.warn ? "warn" : "", i.done ? "done" : "", i.cost ? "cost" : ""].filter(Boolean).join(" ");
      const tail = i.done ? `<span class="note">${esc(i.done)}</span>` : `${i.countdown ? `<span class="cd">in ${i.countdown}</span>` : ""}${i.cost ? `<span class="note">${esc(i.cost)}</span>` : ""}`;
      return `<span class="${cls}"><span class="lbl">${esc(i.text)}</span> <b>${i.at}</b>${tail}</span>`;
    })
    .join('<span class="sep"> · </span>');
  const chips = v.chips.map((c) => `<span class="chip">${esc(c)}</span>`).join("");
  const stamp = v.stamp ? `<span class="stamp">${esc(v.stamp)}</span>` : "";
  return `<span class="now">${v.clock}</span>${items ? `<span class="sep"> · </span>${items}` : ""}${chips}${stamp}`;
}

// What a fired step leaves on the strip, by step id: the stamp's words and, for a lasting state, its chip. Levels name
// their steps, so unknown ids fall back to the label for the stamp and leave no chip.
export const CLOCK_STEP_DONE: Readonly<Record<string, { stamp: string; chip?: string }>> = {
  roll: { stamp: "Roll call" },
  shift: { stamp: "Shift change" },
  lock: { stamp: "Vault open" },
  override: { stamp: "Vault unlocked early", chip: "Vault unlocked" },
  van: { stamp: "Van gone · gate open", chip: "Gate open" },
  dock: { stamp: "Ramp shut", chip: "Ramp shut" },
};

// "04:00 · Vault open"
export function clockStampText(step: string, label: string, at: number, text: (key: string) => string = (k) => k): string {
  const words = CLOCK_STEP_DONE[step]?.stamp ?? (label ? text(label) : "");
  return words ? `${facilityClockText(at)} · ${words}` : "";
}

// The schedule rail (UI4-1): the whole night from start to end, the known steps as ticks, "now" as a needle, and one
// row per note read that names a time. Pure: the host draws it in Tab and on the pause Map.
export interface ScheduleRow {
  // Facility seconds; a span when `until` is set.
  at: number;
  until?: number;
  text: string;
  // done: already fired; early: its consequence came before its time.
  state?: "done" | "early" | "next";
}

export interface ScheduleView {
  from: string;
  to: string;
  // 0..1 along the rail.
  now: number;
  nowText: string;
  rows: Array<{ at: string; pos: number; text: string; state: string }>;
}

export function scheduleRail(o: { start: number; end: number; now: number; rows: readonly ScheduleRow[] }): ScheduleView {
  const span = Math.max(1, o.end - o.start);
  const pos = (s: number) => Math.min(1, Math.max(0, (s - o.start) / span));
  const rows = [...o.rows]
    .sort((a, b) => a.at - b.at)
    .map((r) => ({ at: facilityClockText(r.at) + (r.until !== undefined ? `–${facilityClockText(r.until)}` : ""), pos: pos(r.at), text: r.text, state: r.state ?? "" }));
  return { from: facilityClockText(o.start), to: facilityClockText(o.end), now: pos(o.now), nowText: facilityClockText(o.now, true), rows };
}

export function scheduleRailHtml(v: ScheduleView): string {
  const ticks = v.rows.map((r) => `<i class="tick ${r.state}" style="left:${(r.pos * 100).toFixed(1)}%"></i>`).join("");
  const rows = v.rows.map((r) => `<li class="${r.state}"><b>${r.at}</b> ${esc(r.text)}</li>`).join("");
  return (
    `<div class="rail"><span class="end">${v.from}</span><span class="bar">${ticks}<i class="needle" style="left:${(v.now * 100).toFixed(1)}%"><span>${v.nowText}</span></i></span><span class="end">${v.to}</span></div>` +
    `<ul class="rows">${rows}</ul>`
  );
}
