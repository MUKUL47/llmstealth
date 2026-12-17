import { findLevel } from "../catalog.js";
import { h, icon } from "../dom.js";
import { mapStill } from "../mapstill.js";
import type { Ctx } from "../types.js";
import { button, hint, hints } from "../widgets.js";
import { controlsTable } from "./settings.js";
import { dossierCard } from "./story.js";

type Tab = "map" | "brief" | "controls" | "intel";
// Survives the re-render after Settings, so Back lands on the same tab.
let current: Tab = "map";

function mapTab(ctx: Ctx): HTMLElement[] {
  const info = ctx.pauseInfo;
  if (!info) return [h("p", { class: "note" }, icon("info"), "No map for this level.")];
  const still = info.map ? h("div", { class: "pause-map" }) : null;
  if (still) still.innerHTML = mapStill(info.map, { labels: true, key: "pz", ...(info.marks ? { marks: info.marks } : {}) });
  const rail = info.schedule ? h("div", { class: "schedule", "aria-label": "Schedule" }) : null;
  if (rail) rail.innerHTML = info.schedule!;
  const out: (HTMLElement | null)[] = [
    rail,
    still,
    h(
      "ul",
      { class: "pause-obj", "aria-label": "Objectives" },
      info.objectives.map((o) =>
        h(
          "li",
          { class: o.done ? "done" : o.current ? "now" : "" },
          icon(o.done ? "check" : o.current ? "forward" : "circle"),
          h("span", {}, o.text),
          o.optional ? h("span", { class: "tag" }, "optional") : null,
        ),
      ),
    ),
  ];
  return out.filter((x): x is HTMLElement => x !== null);
}

function briefTab(ctx: Ctx): HTMLElement[] {
  const s = ctx.pauseInfo?.story;
  if (!s) return [h("p", { class: "note" }, icon("info"), "This room has no briefing.")];
  return [dossierCard(s), h("div", { class: "pause-lines" }, s.briefing.map((l) => h("p", { class: l === s.motif ? "motif" : "" }, l)))];
}

function intelTab(ctx: Ctx): HTMLElement[] {
  const items = ctx.intel.length === 0
    ? [h("p", { class: "note" }, icon("info"), "Nothing picked up yet.")]
    : ctx.intel.map((d) =>
        h(
          "div",
          { class: "intel-row" },
          h("b", {}, d.label),
          d.title ? h("span", { class: "dim" }, d.title) : null,
          d.text ? h("p", {}, d.text) : null,
          // A read paper keeps its rows (Sable's clipboard times) so it can be planned from later (U4-5).
          d.rows.length ? h("table", { class: "intel-rows" }, d.rows.map((r) => h("tr", {}, r.map((c) => h("td", {}, c))))) : null,
          d.foot ? h("p", { class: "dim" }, d.foot) : null,
        ),
      );
  // Lantern's lines, including those that came during a menu or the end beat and were never on screen (U3-3).
  const radio = ctx.radioLog.length
    ? [h("h3", { class: "sub-title" }, "Radio log"), ...ctx.radioLog.map((t) => h("div", { class: "intel-row" }, h("b", {}, "Lantern"), h("p", {}, t)))]
    : [];
  return [...items, ...radio];
}

// Every first-time tip, replayable (U3-5); unseen ones are listed dimmed so the page doubles as a checklist.
function tipsList(ctx: Ctx): HTMLElement | null {
  const tips = ctx.pauseInfo?.tips;
  if (!tips?.length) return null;
  return h(
    "div",
    { class: "tips-list", "data-focusable": true, tabindex: "0", "data-key": "c-tips", "aria-label": "Tips" },
    h("h3", { class: "sub-title" }, "Tips"),
    tips.map((t) => {
      const row = h("div", { class: `tip-row${t.seen ? "" : " unseen"}` });
      row.innerHTML = t.html;
      return row;
    }),
  );
}

export function pauseScreen(ctx: Ctx): HTMLElement {
  const level = ctx.pauseLevel ? findLevel(ctx.catalog, ctx.pauseLevel) : null;
  const chapter = level ? ctx.catalog.chapters.find((c) => c.id === level.chapterId) : null;
  const idx = chapter && level ? chapter.levels.indexOf(level) + 1 : 0;
  const sub = level && chapter ? `${level.title} · ${chapter.title}, level ${idx}` : "";
  const levelId = ctx.pauseLevel;
  const tabs: { id: Tab; label: string; ico: string }[] = [
    { id: "map", label: "Map", ico: "map" },
    { id: "brief", label: "Briefing", ico: "doc" },
    { id: "controls", label: "Controls", ico: "pad" },
    // Always there, so the tab row keeps its width (U3-7).
    { id: "intel", label: "Intel", ico: "card" },
  ];
  if (!tabs.some((t) => t.id === current)) current = "map";
  const tabRow = h("div", { class: "tabs", role: "tablist", "aria-label": "Pause sections" });
  const body = h("div", { class: "pause-body", role: "tabpanel" });
  const render = () => {
    tabRow.replaceChildren(
      h("span", { class: "tab-hint hint-kbd" }, h("span", { class: "glyph" }, "Q")),
      h("span", { class: "tab-hint hint-pad" }, h("span", { class: "glyph glyph-pad" }, "L bumper")),
      ...tabs.map((t) => {
        const b = h("button", { type: "button", class: "tab", role: "tab", "data-focusable": true, "data-key": `pt-${t.id}`, "aria-selected": String(t.id === current) }, icon(t.ico), t.label);
        b.addEventListener("click", () => {
          current = t.id;
          render();
        });
        return b;
      }),
      h("span", { class: "tab-hint hint-kbd" }, h("span", { class: "glyph" }, "E")),
      h("span", { class: "tab-hint hint-pad" }, h("span", { class: "glyph glyph-pad" }, "R bumper")),
    );
    const controls = current === "controls" ? [controlsTable(ctx), tipsList(ctx)].filter((x): x is HTMLElement => x !== null) : [];
    body.replaceChildren(...(current === "map" ? mapTab(ctx) : current === "brief" ? briefTab(ctx) : current === "intel" ? intelTab(ctx) : controls));
    body.scrollTop = 0;
  };
  render();
  const root = h(
    "section",
    { class: "screen pause-top", role: "dialog", "aria-modal": "true", "aria-label": "Paused" },
    h(
      "div",
      { class: "pause-grid" },
      h(
        "div",
        { class: "dialog" },
        h("div", { class: "head" }, h("h1", {}, "Paused"), sub ? h("p", {}, sub) : null),
        h(
          "div",
          { class: "panel menu" },
          button({ label: "Resume", ico: "play", autofocus: true, key: "resume", onClick: () => ctx.emit("resume", {}) }),
          button({
            label: "Restart level",
            ico: "restart",
            key: "restart",
            onClick: async () => {
              if (await ctx.confirm({ title: "Restart level?", body: "This run starts over from the beginning.", ok: "Restart" })) ctx.emit("restart", { levelId });
            },
          }),
          button({ label: "Settings", ico: "gear", key: "settings", onClick: () => ctx.go("settings") }),
          button({
            label: "Quit to title",
            ico: "exit",
            key: "quit",
            danger: true,
            onClick: async () => {
              if (await ctx.confirm({ title: "Quit to title?", body: "Progress in this run is lost. Stars and best times you already earned stay.", ok: "Quit", danger: true }))
                ctx.emit("quit", { levelId });
            },
          }),
        ),
        hints(hint("Enter", 0, "Select"), hint("Escape", 1, "Resume")),
      ),
      h("div", { class: "pause-side panel" }, tabRow, body),
    ),
  );
  root.addEventListener("shell:tab", (e) => {
    const i = tabs.findIndex((t) => t.id === current);
    current = tabs[(i + (e as CustomEvent<number>).detail + tabs.length) % tabs.length]!.id;
    render();
  });
  return root;
}
