// HUD decisions the page makes each frame, kept pure so they can be tested without a DOM (critic round 3, UX).

// ---------- alarm strip (U3-2, UI-7) ----------

export type AlarmTier = "calm" | "alert" | "lockdown";

export interface AlarmState {
  level: string;
  // Ticks left in the current tier; 0 while calm.
  ticks: number;
}

export interface AlarmStripView {
  tier: AlarmTier;
  label: string;
  // m:ss left in the tier, null while calm.
  clock: string | null;
  // 1 at the start of the tier, draining to 0.
  frac: number;
  note: string | null;
}

const TIERS: readonly AlarmTier[] = ["calm", "alert", "lockdown"];

export function clockText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// The tier's full length is not in the event, so the page keeps the largest tick count seen since the tier began.
export function alarmFull(prev: { level: string; full: number } | undefined, a: AlarmState): { level: string; full: number } {
  if (!prev || prev.level !== a.level) return { level: a.level, full: a.ticks };
  return { level: a.level, full: Math.max(prev.full, a.ticks) };
}

// until: on a clock level, the facility time the tier ends ("03:58"), so the strip speaks one clock language (U4-8).
// shut: what the lockdown really closed ("Ramp shutter down"); errand: a guard on a job, not a hunt ("Lowell · fixing the
// breaker"). The label follows the worst live state: HUNTED during a chase, SEARCHING during a search (U4-9).
export function alarmStrip(
  a: AlarmState | undefined,
  full: number,
  o: { tickRate?: number; chaser?: string | null; searching?: number; until?: string | null; shut?: readonly string[]; errand?: string | null } = {},
): AlarmStripView {
  const tier = TIERS.includes(a?.level as AlarmTier) ? (a!.level as AlarmTier) : "calm";
  const rate = o.tickRate ?? 20;
  const ticks = tier === "calm" ? 0 : Math.max(0, a!.ticks);
  const searching = o.searching ?? 0;
  const shut = o.shut?.length ? `${o.shut.join(", ")} · exits watched` : "Exits watched";
  // What to do next beats what is happening: a chaser is the most urgent thing on screen.
  const note = o.chaser
    ? `${o.chaser} is after you: break his line of sight`
    : tier === "lockdown"
      ? shut
      : searching > 0
        ? `${searching} guard${searching === 1 ? "" : "s"} searching`
        : tier === "alert"
          ? "They are looking. Stay out of sight"
          : (o.errand ?? null);
  const label = o.chaser ? "HUNTED" : tier === "calm" && searching > 0 ? "SEARCHING" : tier.toUpperCase();
  return {
    tier,
    label,
    clock: tier === "calm" ? null : o.until ? `until ${o.until}` : clockText(ticks / rate),
    frac: tier === "calm" || full <= 0 ? 0 : Math.min(1, ticks / full),
    note,
  };
}

// ---------- tips (U3-5, UI-9) ----------

export const MAX_TEXT_GROUPS = 4;
const CALM_STAGES = new Set(["unaware", "curious"]);
// The player must have moved this recently: a tip before any input lands on a player who is still reading the room.
export const TIP_MOVED_MS = 2000;

export interface TipGate {
  // Highest detection stage any observer has on the player; undefined when nobody does.
  stage: string | undefined;
  alarm: string;
  overlay: boolean;
  tabHeld: boolean;
  // Since the player last moved; Infinity before the first move.
  movedAgoMs: number;
  // Text groups on screen now, the tip not counted.
  textGroups: number;
  // Someone is hunting the player (chase or search).
  hunted?: boolean;
}

export function tipAllowed(g: TipGate): boolean {
  if (g.overlay || g.tabHeld || g.hunted) return false;
  if (g.stage !== undefined && !CALM_STAGES.has(g.stage)) return false;
  if (g.alarm !== "calm") return false;
  if (!(g.movedAgoMs <= TIP_MOVED_MS)) return false;
  return g.textGroups < MAX_TEXT_GROUPS;
}

// Text groups in priority order; the first MAX_TEXT_GROUPS that want to show do, the rest wait (UI-25).
export function textBudget(wanted: readonly (readonly [id: string, on: boolean])[], max = MAX_TEXT_GROUPS): Set<string> {
  const out = new Set<string>();
  for (const [id, on] of wanted) if (on && out.size < max) out.add(id);
  return out;
}

// ---------- prompt and use key (U3-10) ----------

// One prompt choice per frame: the card shows it and the use key acts on it, so the two never disagree.
export class PromptLatch<P extends { target: number }> {
  private held: { target: number; sticky: boolean; at: number } | undefined;
  shown: P | undefined;

  constructor(private readonly holdMs: number) {}

  // `fresh` is this frame's best candidate; `sticky` says it takes over at once (a valid take-down); `keep` rebuilds
  // the held target's prompt, undefined once it left reach.
  pick(fresh: P | undefined, sticky: boolean, now: number, keep: (target: number) => P | undefined): P | undefined {
    if (fresh && (sticky || fresh.target === this.held?.target)) {
      this.held = { target: fresh.target, sticky, at: now };
      return (this.shown = fresh);
    }
    if (this.held && now - this.held.at < this.holdMs) {
      const kept = keep(this.held.target);
      if (kept) return (this.shown = kept);
    }
    this.held = fresh ? { target: fresh.target, sticky, at: now } : undefined;
    return (this.shown = fresh);
  }

  reset(): void {
    this.held = undefined;
    this.shown = undefined;
  }
}

// The peek command has no target: the sim peeks the door it picks. A hold only peeks when that is the card's door.
export function peekMatchesCard(cardTarget: number | undefined, simPeekTarget: number | undefined): boolean {
  return cardTarget !== undefined && cardTarget === simPeekTarget;
}

// ---------- assists (UI-16) ----------

export interface AssistSettings {
  // Detection fill speed multiplier; 1 is the difficulty's own speed.
  detection: number;
  // Wall-clock speed of the sim; ticks stay ticks, so replays and rewinds are unchanged.
  gameSpeed: number;
  // Rewinds never cost a star.
  keepStars: boolean;
}

export const DETECTION_ASSISTS = [0.5, 0.75, 1, 1.25, 1.5] as const;
export const GAME_SPEEDS = [0.7, 0.8, 0.9, 1] as const;

export function defaultAssists(): AssistSettings {
  return { detection: 1, gameSpeed: 1, keepStars: false };
}

// Only help counts: a faster detection setting is a challenge, not an assist.
export function isAssisted(a: AssistSettings): boolean {
  return a.detection < 1 || a.gameSpeed < 1 || a.keepStars;
}

// The detection config the sim starts with. At 1 it is the same object, so an unassisted run is the run it always was.
export function assistDetection<T extends { difficulty: Record<string, number> }>(cfg: T, difficulty: string, scale: number): T {
  if (scale === 1) return cfg;
  const base = cfg.difficulty[difficulty] ?? 1000;
  return { ...cfg, difficulty: { ...cfg.difficulty, [difficulty]: Math.max(1, Math.round(base * scale)) } };
}

// ---------- menus (U3-1) ----------

// Where Back goes from a menu screen with nothing under it: the title, so no menu is ever a dead end.
export function backFallback(screen: string | null, stackEmpty: boolean): "title" | null {
  if (!stackEmpty || screen === null || screen === "title") return null;
  return ["levels", "settings", "credits", "setup"].includes(screen) ? "title" : null;
}

// The very first launch goes straight into the prologue's dossier; the menu appears after it (owner, UI-1).
export function coldOpen(save: { progress: Record<string, unknown>; introSeen: boolean }): boolean {
  return !save.introSeen && Object.keys(save.progress).length === 0;
}
