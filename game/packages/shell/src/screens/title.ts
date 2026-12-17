import { findLevel, levelStates, nextLevel, storyLevels } from "../catalog.js";
import { h } from "../dom.js";
import type { Ctx } from "../types.js";
import { button, hint, hints } from "../widgets.js";

function mark(): SVGSVGElement {
  // A ledger page with an eye slot: the game's mark, drawn with the UI stroke style.
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 48 48");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML =
    '<rect x="8" y="5" width="32" height="38" rx="4" fill="none" stroke="#6cc3e0" stroke-width="2.5"/>' +
    '<path d="M14 15h20M14 21h20M14 33h12" stroke="#a1adc2" stroke-width="2.2" stroke-linecap="round"/>' +
    '<path d="M14 27c3-3.2 6-4.4 8.5-4.4S28 23.8 31 27c-3 3.2-6 4.4-8.5 4.4S17 30.2 14 27z" fill="#0b0e14" stroke="#6cc3e0" stroke-width="2"/>' +
    '<circle cx="22.5" cy="27" r="2" fill="#6cc3e0"/>';
  return svg;
}

export function titleScreen(ctx: Ctx): HTMLElement {
  const { catalog, save } = ctx;
  const cp = save.checkpoint;
  const next = nextLevel(catalog, save);
  const last = save.lastLevel ? findLevel(catalog, save.lastLevel) : null;
  // Continue never replays a cleared level (critic round 2 U14): the checkpoint, the last level if unfinished, else what is next.
  const contLevel = cp ? findLevel(catalog, cp.levelId) : last && !save.progress[last.id]?.cleared ? last : last ? next : null;
  const states = levelStates(catalog, save);
  const counted = new Set(storyLevels(catalog).map((l) => l.id));
  const earned = states.filter((s) => counted.has(s.level.id)).reduce((a, s) => a + s.stars, 0);
  const total = storyLevels(catalog).filter((l) => l.playable).length * 3;
  const canContinue = contLevel !== null && states.some((s) => s.level.id === contLevel.id && s.lock === "open");
  // Every built contract cleared: Continue would only replay the last one, so it opens Level select instead (U4-21).
  const allDone = canContinue && !cp && !!save.progress[contLevel!.id]?.cleared;
  // With Continue already leading to the next contract, a second button to the same place is noise.
  const showPlay = !canContinue || next?.id !== contLevel?.id;

  const menu = h(
    "nav",
    { class: "menu", "aria-label": "Main menu" },
    button({
      label: "Continue",
      sub: allDone ? "All contracts closed · more soon" : canContinue ? `${cp ? "From checkpoint · " : ""}${contLevel!.title}` : "No run yet",
      ico: "play",
      primary: canContinue,
      disabled: !canContinue,
      autofocus: canContinue,
      key: "continue",
      onClick: () => (allDone ? ctx.go("levels") : ctx.emit("continue", { levelId: contLevel!.id, checkpoint: cp?.levelId === contLevel!.id ? cp : null })),
    }),
    !showPlay ? null : button({
      label: canContinue ? "Play" : "New contract",
      sub: next ? (next.ref ? `${next.ref} · ${next.title}` : next.title) : "Nothing to play yet",
      ico: "forward",
      primary: !canContinue,
      disabled: !next,
      autofocus: !canContinue,
      key: "play",
      onClick: () => {
        if (!next) return;
        if (!ctx.save.onboarded) ctx.go("setup");
        else ctx.emit("play", { levelId: next.id });
      },
    }),
    button({ label: "Level select", sub: `${earned} of ${total} stars`, ico: "map", key: "levels", onClick: () => ctx.go("levels") }),
    button({ label: "Settings", ico: "gear", key: "settings", onClick: () => ctx.go("settings") }),
    button({ label: "Credits", ico: "info", key: "credits", onClick: () => ctx.go("credits") }),
  );

  return h(
    "section",
    { class: "screen title", "aria-label": "Title" },
    h(
      "div",
      {},
      h(
        "div",
        { class: "brand" },
        h("div", { class: "mark" }, mark(), h("span", { class: "ver" }, `v${ctx.version}`)),
        h("h1", {}, "Ghost ", h("span", {}, "Ledger")),
        h("p", {}, "Halyard Office. Document storage. Discreet retrieval. Paid on receipt."),
      ),
      menu,
      h("div", { style: "margin-top:24px" }, hints(hint("Enter", 0, "Select"), hint("↑↓", "D-pad", "Move"))),
    ),
    h("div", { class: "art" }),
  );
}
