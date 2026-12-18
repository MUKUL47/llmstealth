// One bark per stage transition, and no line that takes back what the last one said (loop 2 FIXLIST C9, ux 5): the
// player reads a guard's words at the exact moment he needs to know whether he was seen.

export type BarkRank = 0 | 1 | 2;
// Seconds in which a guard's next bark must say more than his last one, not the same or less.
export const BARK_GAP_S = 3;

// Calm, wary (curious through searching), alert (spotted, chase, detain): the shell's guardState classes.
export function barkRank(cls: "calm" | "suspicious" | "alert" | string): BarkRank {
  return cls === "alert" ? 2 : cls === "suspicious" ? 1 : 0;
}

const SEES = /\b(?:(?<!where\s)I\s+(?:can\s+)?see\s+you|there\s+you\s+are|got\s+you)\b/i;
const NOT_SEES = /\b(?:I\s+(?:can(?:'|\u2019)?t|cannot|don(?:'|\u2019)?t)\s+see\s+you|lost\s+(?:you|him|them))\b/i;

// The line with any sentence that claims more than the rank allows taken out: below alert a guard has not seen the
// player, so "I can see you" goes; a sentence that sees and one that does not, in one line, both go. Undefined when
// nothing is left.
export function stageSafeLine(text: string, rank: BarkRank): string | undefined {
  const cut = text.indexOf(": ");
  const head = cut > 0 && cut < 40 ? text.slice(0, cut + 2) : "";
  const body = head ? text.slice(head.length) : text;
  const parts = body.match(/[^.!?]+[.!?]*\s*/g) ?? [body];
  const sees = parts.some((p) => SEES.test(p) && !NOT_SEES.test(p));
  const blind = parts.some((p) => NOT_SEES.test(p));
  const kept = parts.filter((p) => {
    const s = SEES.test(p) && !NOT_SEES.test(p);
    const n = NOT_SEES.test(p);
    if (sees && blind && (s || n)) return false;
    return !(s && rank < 2);
  });
  const out = kept.join("").trim();
  return out ? head + out : undefined;
}

// Per speaker: a bark passes when it is his first, when BARK_GAP_S has passed since his last, or when it escalates.
export class BarkGate {
  private last = new Map<number, { t: number; rank: BarkRank }>();

  allow(speaker: number, rank: BarkRank, nowS: number): boolean {
    const l = this.last.get(speaker);
    if (l && nowS - l.t < BARK_GAP_S && rank <= l.rank) return false;
    this.last.set(speaker, { t: nowS, rank });
    return true;
  }

  reset(): void {
    this.last.clear();
  }
}
