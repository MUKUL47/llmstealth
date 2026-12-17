import type { CatalogLevel } from "../catalog.js";
import { formatTime } from "../catalog.js";
import { h, icon, stars } from "../dom.js";
import { mapExits, mapStill } from "../mapstill.js";
import { caughtView, money, splitClue, type CaughtInput, type DebriefView, type DocumentView } from "../story.js";
import type { BriefingInput, Ctx } from "../types.js";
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

export function briefingScreen(ctx: Ctx): HTMLElement {
  const { story: s, map } = ctx.payload as BriefingInput;
  const motifAt = Math.max(0, s.briefing.findIndex((l) => l === s.motif));
  const exitsAt = LINE_START + (s.briefing.length > 0 ? motifAt : 0) * LINE_STEP + 0.5;
  const exits = map ? mapExits(map) : [];
  const begin = () => ctx.emit("begin", { levelId: s.id });

  const pay = h(
    "table",
    { class: "pay" },
    h("tr", {}, h("td", { class: "st" }, "★"), h("td", {}, s.stars.find((x) => x.star === 1)?.text ?? "Finish"), h("td", { class: "amt" }, money(s.fee))),
    s.bonuses.map((b) => h("tr", {}, h("td", { class: "st" }, "★".repeat(b.star)), h("td", {}, s.stars.find((x) => x.star === b.star)?.text ?? b.kind), h("td", { class: "amt" }, `+${money(b.amount)}`))),
  );
  const card = h(
    "article",
    { class: "dossier paper", "aria-label": `Contract ${s.ref}` },
    h("div", { class: "card-head" }, icon("office"), h("span", { class: "org" }, "Halyard Office · Contract"), h("span", { class: "ref" }, s.ref)),
    s.client ? h("div", { class: "fld" }, h("span", {}, "Client"), h("span", {}, h("b", {}, s.client.name), h("br"), s.client.presentedAs)) : null,
    h("div", { class: "fld" }, h("span", {}, "Job"), h("span", {}, `${s.title} · ${s.location}`)),
    h("div", { class: "fld" }, h("span", {}, "Summary"), h("span", {}, s.summary)),
    h("div", { class: "fld" }, h("span", {}, "Dossier"), h("ol", { class: "dl" }, s.dossier.map((d) => h("li", {}, d)))),
    h("div", { class: "fld last" }, h("span", {}, "Fee"), pay),
    s.handler ? h("div", { class: "margin-note" }, h("span", { class: "hand" }, s.handler), h("span", { class: "sig" }, icon("lantern"), h("span", { class: "hand" }, "L."))) : null,
    h("span", { class: "stamp", style: "--r:-7deg;animation-delay:.4s" }, "Issued"),
  );

  const lines = s.briefing.map((l, i) => h("p", { class: l === s.motif ? "motif" : "", style: `animation-delay:${LINE_START + i * LINE_STEP}s` }, l));
  const still = map
    ? h(
        "figure",
        { class: "still" },
        h("div", { class: "still-map" }),
        h("figcaption", { style: `animation-delay:${exitsAt}s` }, exits.length === 1 ? "1 way out. Find the others yourself." : `${exits.length} ways out.`),
      )
    : null;
  if (still) (still.firstElementChild as HTMLElement).innerHTML = mapStill(map, { exits: true, exitsDelay: exitsAt, key: `b-${s.id}`, labels: true });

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
        button({ label: "Begin", sub: "Any key", ico: "play", primary: true, autofocus: true, key: "begin", onClick: begin }),
      ),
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
        return h("div", { class: blank ? "row blank" : "row" }, r.map((c, j) => h("span", { class: j === r.length - 1 ? "amt" : "" }, j === r.length - 1 && d.clue?.includes(c) && c ? h("mark", { class: "hl", style: `animation-delay:${0.6 + i * 0.18}s` }, c) : c)));
      }),
      d.foot ? h("div", { class: "sigs" }, d.foot) : null,
    );
  } else {
    paper = h("div", { class: `doc-paper doc-${d.kind} paper` }, d.title ? h("h6", {}, d.title) : null, h("p", {}, withClue(d.text, d.clue)));
  }
  const note = d.rows.length || d.later
    ? h(
        "div",
        { class: "readnote" },
        d.rows.length ? h("p", {}, withClue(d.text, d.clue, 0.5)) : null,
        d.later ? h("p", { class: "later" }, h("small", {}, "On a second look"), h("br"), withClue(d.later.text, d.later.clue, 1.8)) : null,
      )
    : null;
  return h(
    "section",
    { class: "screen center story-doc", role: "dialog", "aria-modal": "true", "aria-label": d.title || d.label },
    h(
      "div",
      { class: "doc-wrap" },
      h("div", { class: "crumb" }, icon(d.kind === "terminal" ? "screen" : "doc"), d.label),
      h("div", { class: "doc-body" }, paper, note),
      h("div", { class: "doc-foot" }, hints(hint("Any key", 0, "Close")), button({ label: "Close", key: "close", autofocus: true, onClick: close })),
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
  const srow = (ok: boolean, label: string, note: string) =>
    h("div", { class: ok ? "srow" : "srow off" }, h("span", { class: ok ? "ok" : "no" }, icon(ok ? "check" : "cross")), h("span", {}, label), h("span", { class: "dim" }, note));

  const panel = h(
    "div",
    { class: "dpanel" },
    h("h3", {}, `Debrief · ${v.ref}`),
    h("div", { class: "t" }, v.title),
    h("div", { class: "dstars" }, stars(n, "big"), h("span", { class: "dim" }, `${n} of 3 stars`)),
    v.stars.map((s) => srow(s.met, `${"★".repeat(s.star)} ${s.text}`, s.voided ? "lost to a rewind" : s.met ? "earned" : "not earned")),
    h("div", { class: "rule" }),
    v.objectives.map((o) => srow(o.done, o.text, o.optional ? "optional" : o.done ? "done" : "missed")),
    h(
      "div",
      { class: "dstats" },
      h("span", {}, icon("clock"), formatTime(v.timeS)),
      h("span", {}, icon("eye"), `Spotted ${v.spots}`),
      h("span", {}, icon("restart"), v.rewinds === null ? "Rewind off" : `Rewinds ${v.rewinds}`),
    ),
    h(
      "nav",
      { class: "menu", "aria-label": "After the job" },
      next ? button({ label: "Next contract", sub: `${next.ref ? `${next.ref} · ` : ""}${next.title}`, ico: "forward", primary: true, autofocus: true, key: "next", onClick: () => ctx.emit("play", { levelId: next.id }) }) : null,
      button({ label: "Replay", ico: "restart", autofocus: !next, key: "replay", onClick: () => ctx.emit("restart", { levelId: v.levelId }) }),
      button({ label: "Level select", ico: "map", key: "levels", onClick: () => ctx.emit("quit", { levelId: v.levelId, to: "levels" }) }),
    ),
  );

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
      h("div", { class: "hr" }),
      li("Fee ★", money(v.fee), v.feeEarned ? "" : "lost"),
      v.lines.map((l) => li(`Bonus ${"★".repeat(l.star)} ${l.text}`, money(l.amount), l.earned ? "" : "lost")),
      h("div", { class: "hr" }),
      li("Paid to operative", money(v.paid), "tot"),
      // The owner kept this mismatch: what the Office received is not what it paid out.
      v.remitted !== null ? li("Received for contract", money(v.remitted), "odd") : null,
      h("div", { class: "hr" }),
      v.styleLine ? h("div", { class: "remark" }, v.styleLine) : null,
      v.tally ? h("div", { class: "tally" }, v.tally) : null,
      h("div", { class: "stamp-row" }, h("span", { class: "stamp red", style: "--r:-12deg;animation-delay:1.2s" }, "Paid")),
    ),
  );
  return h(
    "section",
    { class: "screen story-debrief", role: "dialog", "aria-modal": "true", "aria-label": `Debrief: ${v.title}` },
    h("div", { class: "debrief" }, panel, receipt),
  );
}

// ---------- caught ----------

export function caughtScreen(ctx: Ctx): HTMLElement {
  const c = ctx.payload as CaughtInput;
  const { line, tip } = caughtView(c);
  return h(
    "section",
    { class: "screen story-caught", role: "alertdialog", "aria-modal": "true", "aria-label": "Caught" },
    h(
      "div",
      { class: "caught-card" },
      h("div", { class: "caught-head" }, icon("alert"), h("h1", {}, "Caught")),
      h("p", { class: "caught-line" }, line),
      h("p", { class: "caught-tip" }, h("b", {}, "Tip "), tip),
      h(
        "div",
        { class: "caught-acts" },
        c.canRewind ? button({ label: "Rewind", sub: "Back 10 s", ico: "back", primary: true, autofocus: true, key: "rewind", onClick: () => ctx.emit("rewind", { levelId: c.levelId }) }) : null,
        button({ label: "Restart", sub: "From the start", ico: "restart", primary: !c.canRewind, autofocus: !c.canRewind, key: "restart", onClick: () => ctx.emit("restart", { levelId: c.levelId }) }),
        button({ label: "Level select", sub: "L", ico: "map", key: "levels", onClick: () => ctx.emit("quit", { levelId: c.levelId, to: "levels" }) }),
      ),
      hints(...(c.canRewind ? [hint("Backspace", 1, "Rewind")] : []), hint("Enter", 0, "Select")),
    ),
  );
}
