import type { CatalogLevel } from "../catalog.js";
import { formatTime } from "../catalog.js";
import { h, icon, stars } from "../dom.js";
import { mapExits, mapStill } from "../mapstill.js";
import { caughtView, money, splitClue, type CaughtInput, type ChapterCloseView, type DebriefView, type DocumentView, type StoryLevel } from "../story.js";
import type { BriefingInput, Ctx } from "../types.js";
import { keyGlyph } from "../glyphs.js";
import { button, hint, hints } from "../widgets.js";

const LINE_STEP = 0.7;
const LINE_START = 0.3;

function withClue(text: string, clue: string | null, delay = 0.6): (Node | string)[] {
  const [a, b, c] = splitClue(text, clue);
  return b ? [a, h("mark", { class: "hl", style: `animation-delay:${delay}s` }, b), c] : [a];
}

function lanternMark(): HTMLElement {
  return h("span", { class: "who" }, icon("lantern"), "Lantern");
}

// ---------- briefing ----------

// The contract card: shared by the briefing and the pause card's Briefing tab.
export function dossierCard(s: StoryLevel): HTMLElement {
  const pay = h(
    "table",
    { class: "pay" },
    h("tr", {}, h("td", { class: "st" }, "★"), h("td", {}, s.stars.find((x) => x.star === 1)?.text ?? "Finish"), h("td", { class: "amt" }, money(s.fee))),
    s.bonuses.map((b) => h("tr", {}, h("td", { class: "st" }, "★".repeat(b.star)), h("td", {}, s.stars.find((x) => x.star === b.star)?.text ?? b.kind), h("td", { class: "amt" }, `+${money(b.amount)}`))),
  );
  return h(
    "article",
    { class: "dossier paper", "aria-label": `Contract ${s.ref}` },
    h("div", { class: "card-head" }, icon("office"), h("span", { class: "org" }, "Halyard Office · Contract"), h("span", { class: "ref" }, s.ref)),
    s.drop ? h("div", { class: "drop dimink" }, s.drop) : null,
    s.stamp ? h("div", { class: "office-stamp" }, s.stamp) : null,
    s.client ? h("div", { class: "fld" }, h("span", {}, "Client"), h("span", {}, h("b", {}, s.client.name), h("br"), s.client.presentedAs)) : null,
    h("div", { class: "fld" }, h("span", {}, "Job"), h("span", {}, `${s.title} · ${s.location}`)),
    h("div", { class: "fld" }, h("span", {}, "Summary"), h("span", {}, s.summary)),
    h("div", { class: "fld" }, h("span", {}, "Dossier"), h("ol", { class: "dl" }, s.dossier.map((d) => h("li", {}, d)))),
    h("div", { class: "fld last" }, h("span", {}, "Fee"), pay),
    s.clause ? h("div", { class: "clause dimink" }, s.clause) : null,
    // Tally's pencil on the Office's card: the arc of trust, in graphite.
    s.pencil ? h("div", { class: "card-pencil tally" }, s.pencil) : null,
    s.handler ? h("div", { class: "margin-note" }, h("span", { class: "hand" }, s.handler), h("span", { class: "sig" }, icon("lantern"), h("span", { class: "hand" }, "L."))) : null,
    h("span", { class: "stamp", style: "--r:-7deg;animation-delay:.4s" }, "Issued"),
  );
}

export function briefingScreen(ctx: Ctx): HTMLElement {
  const { story: s, map, marks, exitNote } = ctx.payload as BriefingInput;
  const motifAt = Math.max(0, s.briefing.findIndex((l) => l === s.motif));
  const exitsAt = LINE_START + (s.briefing.length > 0 ? motifAt : 0) * LINE_STEP + 0.5;
  const exits = map ? mapExits(map) : [];
  const begin = () => ctx.emit("begin", { levelId: s.id });

  const card = dossierCard(s);

  const lines = s.briefing.map((l, i) => h("p", { class: l === s.motif ? "motif" : "", style: `animation-delay:${LINE_START + i * LINE_STEP}s` }, l));
  const still = map
    ? h(
        "figure",
        { class: "still" },
        h("div", { class: "still-map" }),
        h("figcaption", { style: `animation-delay:${exitsAt}s` }, `${s.exitsLine ?? (exits.length === 1 ? "1 way out. Count again anyway." : `${exits.length} ways out.`)}${exitNote ? ` ${exitNote}` : ""}`),
      )
    : null;
  // The same marks as the pause and Tab maps: start, objective, exits with their locks (U3-11).
  if (still) (still.firstElementChild as HTMLElement).innerHTML = mapStill(map, { exits: true, exitsDelay: exitsAt, key: `b-${s.id}`, labels: true, ...(marks ? { marks } : {}) });

  const side = h(
    "div",
    { class: "brief-side" },
    h(
      "div",
      { class: "brief-panel" },
      h("div", { class: "hdr" }, h("span", {}, `${s.ref} · ${s.title.toUpperCase()}`), h("span", {}, "Briefing")),
      lines,
      h(
        "div",
        { class: "brief-foot" },
        lanternMark(),
        button({ label: "Begin", ico: "play", primary: true, autofocus: true, key: "begin", onClick: begin }),
      ),
      hints(hint("Enter", 0, "Begin"), hint("Escape", 1, "Level select")),
    ),
    still,
    h(
      "div",
      { class: "brief-obj" },
      h("h3", { class: "panel-title" }, "Objectives"),
      h("ul", {}, s.objectives.map((o) => h("li", {}, icon("circle"), h("span", {}, o.text), o.optional ? h("span", { class: "tag" }, "optional") : null))),
    ),
  );

  return h("section", { class: "screen story-brief", role: "dialog", "aria-modal": "true", "aria-label": `Briefing: ${s.title}` }, h("div", { class: "brief-grid" }, card, side));
}

// ---------- document ----------

export function documentScreen(ctx: Ctx): HTMLElement {
  const d = ctx.payload as DocumentView;
  const close = () => ctx.back();
  let paper: HTMLElement;
  if (d.kind === "terminal") {
    const parts = d.text.split(/(?<=\.) /);
    paper = h(
      "div",
      { class: "doc-term" },
      h("div", { class: "bar" }, h("span", {}, d.title || "Terminal"), h("span", {}, "read only")),
      parts.map((p, i) => h("div", { class: "tl", style: `animation-delay:${0.2 + i * 0.3}s` }, withClue(p, d.clue && p.includes(d.clue) ? d.clue : null, 0.4 + parts.length * 0.3))),
      h("span", { class: "cur" }),
    );
  } else if (d.rows.length) {
    paper = h(
      "div",
      { class: "doc-paper doc-stubs paper" },
      d.title ? h("h6", {}, d.title) : null,
      d.rows.map((r, i) => {
        const blank = r.every((c, j) => j === 0 || c === "" || c.toLowerCase() === "blank");
        const marked = d.mark === i;
        const hl = (c: string) => h("mark", { class: "hl", style: `animation-delay:${0.6 + i * 0.18}s` }, c);
        // Logs have four columns; the stub book's three-column grid would wrap them.
        const cols = r.length === 4 ? "grid-template-columns:76px 52px 1fr 104px" : undefined;
        return h(
          "div",
          { class: blank ? "row blank" : "row", style: cols },
          r.map((c, j) => h("span", { class: j === r.length - 1 ? "amt" : "" }, c && (marked || (j === r.length - 1 && d.clue?.includes(c))) ? hl(c) : c)),
        );
      }),
      d.foot ? h("div", { class: "sigs" }, d.foot) : null,
    );
  } else {
    // The foot prints on every kind: a memo's routing line is part of the paper (story S4-5).
    paper = h("div", { class: `doc-paper doc-${d.kind} paper` }, d.title ? h("h6", {}, d.title) : null, h("p", {}, withClue(d.text, d.clue)), d.foot ? h("div", { class: "sigs" }, d.foot) : null);
  }
  const note = d.rows.length || d.later || d.aside
    ? h(
        "div",
        { class: "readnote" },
        d.rows.length ? h("p", {}, withClue(d.text, d.clue, 0.5)) : null,
        d.aside ? h("p", { class: "aside" }, h("small", {}, "Tally"), h("br"), withClue(d.aside.text, d.aside.clue, 0.9)) : null,
        d.later ? h("p", { class: "later" }, h("small", {}, "On a second look"), h("br"), withClue(d.later.text, d.later.clue, 1.8)) : null,
      )
    : null;
  return h(
    "section",
    { class: "screen center story-doc", role: "dialog", "aria-modal": "true", "aria-label": d.title || d.label },
    // One centred column: crumb, paper, the reader's note, one Close (U3-16).
    h(
      "div",
      { class: "doc-wrap doc-col" },
      h("div", { class: "crumb" }, icon(d.kind === "terminal" ? "screen" : "doc"), d.label),
      paper,
      note,
      h("div", { class: "doc-foot" }, button({ label: "Close", sub: "any key", key: "close", autofocus: true, onClick: close })),
    ),
  );
}

// ---------- debrief ----------

export interface DebriefPayload {
  view: DebriefView;
  next: CatalogLevel | null;
}

export function debriefScreen(ctx: Ctx): HTMLElement {
  const { view: v, next } = ctx.payload as DebriefPayload;
  const n = v.earned.filter(Boolean).length;
  const li = (label: string, value: string, cls = "") => h("div", { class: `li ${cls}`.trim() }, h("span", {}, label), h("span", { class: "lead" }), h("span", { class: "v" }, value));
  const srow = (ok: boolean, label: string, note: string, skipped = false) =>
    h("div", { class: ok ? "srow" : "srow off" }, h("span", { class: ok ? "ok" : skipped ? "skip" : "no" }, icon(ok ? "check" : skipped ? "dash" : "cross")), h("span", {}, label), h("span", { class: "dim" }, note));
  // A star that restates an objective says it once (critic round 2 U28).
  const starTexts = new Set(v.stars.map((s) => s.text.trim().toLowerCase()));

  const panel = h(
    "div",
    { class: "dpanel" },
    h("h3", {}, `Debrief · ${v.ref}`),
    h("div", { class: "t" }, v.title),
    h("div", { class: "dstars" }, stars(n, "big"), h("span", { class: "dim" }, `${n} of 3 stars`)),
    v.stars.map((s) => srow(s.met, `${"★".repeat(s.star)} ${s.text}`, s.voided ? "lost to a rewind" : s.met ? "earned" : "not earned")),
    h("div", { class: "rule" }),
    v.objectives.filter((o) => !starTexts.has(o.text.trim().toLowerCase())).map((o) => srow(o.done, o.text, o.done ? "done" : o.optional ? "skipped" : "missed", o.optional && !o.done)),
    h(
      "div",
      { class: "dstats" },
      h("span", {}, icon("clock"), formatTime(v.timeS), v.parS !== null ? h("span", { class: "dim" }, ` / par ${formatTime(v.parS)}`) : null),
      h("span", {}, icon("eye"), `Spotted ${v.spots}`),
      v.noticed !== null ? h("span", {}, icon("info"), `Noticed ${v.noticed}`) : null,
      v.neverNoticed ? h("span", { class: "badge ok" }, icon("check"), "Never noticed") : null,
      // The generic chip above already says it when the level's own badge is the same one.
      v.badges.filter((b) => !(v.neverNoticed && b.id === "never-noticed")).map((b) => h("span", { class: "badge ok", title: b.text }, icon("check"), b.name)),
      h("span", {}, icon("restart"), v.rewinds === null ? "Rewind off" : `Rewinds ${v.rewinds}`),
    ),
    h(
      "nav",
      { class: "menu", "aria-label": "After the job" },
      // The chapter's last contract closes the file first; any contract still unplayed waits on the close card.
      v.close ? button({ label: "Close the file", sub: v.close.title, ico: "doc", primary: true, autofocus: true, key: "close-file", onClick: () => showClose() }) : null,
      next && !v.close ? button({ label: "Next contract", sub: `${next.ref ? `${next.ref} · ` : ""}${next.title}`, ico: "forward", primary: true, autofocus: true, key: "next", onClick: () => ctx.emit("play", { levelId: next.id }) }) : null,
      button({ label: "Replay", ico: "restart", autofocus: !next && !v.close, key: "replay", onClick: () => ctx.emit("restart", { levelId: v.levelId }) }),
      button({ label: "Level select", ico: "map", key: "levels", onClick: () => ctx.emit("quit", { levelId: v.levelId, to: "levels" }) }),
      // Settings and Credits were unreachable after a contract without a reload (U3-1).
      button({ label: "Title", ico: "exit", key: "title", onClick: () => ctx.emit("quit", { levelId: v.levelId, to: "title" }) }),
    ),
    hints(hint("Enter", 0, "Select"), hint("Escape", 1, "To Level select")),
  );

  /*
   * The Office never prints its own take (Lantern omits, never lies). It shows only on the carbon under the slip,
   * which the player turns over; Tally's pencil line is written on the carbon, so it appears with it.
   */
  let carbon: HTMLElement | null = null;
  let turnCarbon: (() => void) | null = null;
  if (v.remitted !== null) {
    const back = h(
      "div",
      { class: "carbon-back", hidden: true },
      h("div", { class: "c dimink" }, "Carbon copy · not for the operative"),
      li("Received for contract", money(v.remitted), "odd"),
      li("Paid to operative", money(v.paid)),
      v.tally ? h("div", { class: "tally" }, v.tally) : null,
      // The earlier carbons stack under this one; the column is what chapter 4 lays against Veyne's sheet.
      v.column.length ? h("div", { class: "tally column", "aria-label": "Earlier carbons" }, [...v.column, { ref: v.ref, remitted: v.remitted }].map((c) => h("div", { class: c.remitted === null ? "blank" : "" }, c.remitted === null ? " " : money(c.remitted, false)))) : null,
    );
    const turn = (): void => {
      if (!back.hidden) return;
      back.hidden = false;
      carbon!.classList.add("turned");
      flip.remove();
    };
    const flip = button({ label: "Turn the carbon", sub: "E · turn it over", ico: "doc", key: "carbon", onClick: turn });
    carbon = h("div", { class: "carbon", "aria-label": "Carbon copy" }, h("div", { class: "carbon-face dimink" }, "A faint carbon sits under the slip."), flip, back);
    turnCarbon = turn;
  }

  const receipt = h(
    "div",
    { class: "rcpt-wrap" },
    h(
      "div",
      { class: "rcpt", role: "document", "aria-label": "Receipt" },
      h("div", { class: "c brandline" }, icon("office"), h("b", {}, "HALYARD OFFICE")),
      h("div", { class: "c dimink" }, "Document storage · remittance"),
      h("div", { class: "hr" }),
      li("Contract", v.ref),
      li("Job", v.title),
      li("Operative", "TALLY"),
      h("div", { class: "hr" }),
      v.debrief.map((d) => h("div", { class: "remark" }, d)),
      v.remark ? h("div", { class: "margin-note rcpt-note" }, h("span", { class: "hand" }, v.remark), h("span", { class: "sig" }, icon("lantern"), h("span", { class: "hand" }, "L."))) : null,
      h("div", { class: "hr" }),
      li("Fee ★", money(v.fee), v.feeEarned ? "" : "lost"),
      // Star number only: the long goal text wrapped on the narrow slip, and the panel beside it already names it.
      v.lines.map((l) => li(`Bonus ${"★".repeat(l.star)}`, money(l.amount), l.earned ? "" : "lost")),
      h("div", { class: "hr" }),
      li("Paid to operative", money(v.paid), "tot"),
      h("div", { class: "hr" }),
      v.styleLine ? h("div", { class: "remark" }, v.styleLine) : null,
      v.uncounted ? h("div", { class: "uncounted dimink" }, h("small", {}, "Not counted"), h("br"), v.uncounted) : null,
      h("div", { class: "stamp-row" }, h("span", { class: "stamp red", style: "--r:-12deg;animation-delay:1.2s" }, "Paid"), v.assisted ? h("span", { class: "stamp small", style: "--r:6deg;animation-delay:1.5s" }, "Assisted") : null),
    ),
    carbon,
  );
  const body = h("div", { class: "debrief" }, panel, receipt);
  const root = h("section", { class: "screen story-debrief", role: "dialog", "aria-modal": "true", "aria-label": `Debrief: ${v.title}` }, body);
  // The chapter's last slip turns into the close card in place, so the overlay and its keys stay the debrief's.
  function showClose(): void {
    if (!v.close) return;
    const card = chapterClose(v.close, ctx, v.levelId, next);
    body.replaceWith(card);
    card.querySelector<HTMLElement>('[data-key="levels"]')?.focus({ preventScroll: true });
  }
  // E (and the pad's right bumper) arrive as the shell's tab step.
  if (turnCarbon) root.addEventListener("shell:tab", () => turnCarbon?.());
  return root;
}

// ---------- chapter close ----------

// The chapter's carbons fanned, Tally's column beside them, and the next chapter's card stamped settled (story S4-10).
function chapterClose(c: ChapterCloseView, ctx: Ctx, levelId: string, next: CatalogLevel | null): HTMLElement {
  const n = c.carbons.length;
  return h(
    "div",
    { class: "chapter-close" },
    h("h3", {}, c.title),
    h(
      "div",
      { class: "fan", "aria-label": "Carbons" },
      c.carbons.map((k, i) =>
        h(
          "div",
          { class: k.remitted === null ? "fan-carbon blank" : "fan-carbon", style: `--i:${i};--r:${(i - (n - 1) / 2) * 5}deg` },
          h("div", { class: "dimink" }, k.ref),
          h("div", { class: "amt" }, k.remitted === null ? "—" : money(k.remitted, false)),
          // The pencil ticks a carbon only against a ledger row the player has read.
          c.ticked && k.remitted !== null && i > 0 ? h("span", { class: "tick hand", "aria-label": "matches a ledger row" }, "✓") : null,
        ),
      ),
    ),
    h("p", { class: "tally" }, c.partial && c.carbons.some((k) => k.remitted === null) ? c.partial : c.ticked && c.matched ? c.matched : c.pencil),
    h("div", { class: "next-card" }, h("div", { class: "dimink" }, c.nextRef), h("b", {}, c.nextTitle), h("span", { class: "stamp red", style: "--r:-8deg;animation-delay:.9s" }, c.stamp)),
    h("p", { class: "dimink close-line" }, c.line),
    h(
      "nav",
      { class: "menu", "aria-label": "After the chapter" },
      next ? button({ label: "Unplayed contract", sub: `${next.ref ? `${next.ref} · ` : ""}${next.title}`, ico: "forward", key: "next", onClick: () => ctx.emit("play", { levelId: next.id }) }) : null,
      button({ label: "Level select", ico: "map", key: "levels", onClick: () => ctx.emit("quit", { levelId, to: "levels" }) }),
      button({ label: "Title", ico: "exit", key: "title", onClick: () => ctx.emit("quit", { levelId, to: "title" }) }),
    ),
  );
}

// ---------- caught ----------

export function caughtScreen(ctx: Ctx): HTMLElement {
  const c = ctx.payload as CaughtInput;
  const { line, tip, quote, margin } = caughtView(c);
  return h(
    "section",
    { class: "screen story-caught", role: "alertdialog", "aria-modal": "true", "aria-label": "Caught" },
    h(
      "div",
      { class: "caught-card" },
      h("div", { class: "caught-head" }, icon("alert"), h("h1", {}, "Caught")),
      h("p", { class: "caught-line" }, line),
      quote ? h("p", { class: "caught-quote" }, quote) : null,
      h("div", { class: "margin-note caught-margin" }, h("span", { class: "hand" }, margin), h("span", { class: "sig" }, icon("lantern"), h("span", { class: "hand" }, "L."))),
      h("p", { class: "caught-tip" }, h("b", {}, "Tip "), tip),
      h(
        "div",
        { class: "caught-acts" },
        c.canRewind ? button({ label: "Rewind", sub: c.rewindLabel ?? "Back to the last quiet moment", ico: "back", primary: true, autofocus: true, key: "rewind", onClick: () => ctx.emit("rewind", { levelId: c.levelId }) }) : null,
        c.checkpointLabel ? button({ label: "Checkpoint", sub: c.checkpointLabel, ico: "restart", primary: !c.canRewind, autofocus: !c.canRewind, key: "checkpoint", onClick: () => ctx.emit("checkpoint", { levelId: c.levelId }) }) : null,
        button({ label: "Restart", sub: "From the start", ico: "restart", primary: !c.canRewind && !c.checkpointLabel, autofocus: !c.canRewind && !c.checkpointLabel, key: "restart", onClick: () => ctx.emit("restart", { levelId: c.levelId }) }),
        button({ label: "Level select", ico: "map", key: "levels", onClick: () => ctx.emit("quit", { levelId: c.levelId, to: "levels" }) }),
        c.offerAssist ? button({ label: "Want it gentler?", sub: "Easy, show all guards, assists", ico: "gear", key: "assist", onClick: () => ctx.go("settings") }) : null,
      ),
      // L has no pad twin (the pad moves focus to the button instead), so its hint shows on keyboard only.
      hints(...(c.canRewind ? [hint("Backspace", 1, "Rewind")] : c.checkpointLabel ? [hint("Backspace", 1, "Checkpoint")] : []), hint("Enter", 0, "Select"), h("span", { class: "hint-kbd" }, keyGlyph("KeyL"), "Level select")),
    ),
  );
}
