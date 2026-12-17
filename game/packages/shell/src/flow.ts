import type { ShellEvents } from "./types.js";

const LEAVES: ReadonlySet<keyof ShellEvents> = new Set<keyof ShellEvents>(["play", "continue", "resume", "restart", "begin", "rewind", "checkpoint"]);

// Whether an event closes the shell once its listeners ran. A listener that opened a screen of its own (play boots the
// level, which opens the briefing) keeps that screen: closing after it would kill the briefing unread (critic round 2 U1).
export function closesShell(ev: keyof ShellEvents, openedDuringListeners: boolean): boolean {
  return LEAVES.has(ev) && !openedDuringListeners;
}
