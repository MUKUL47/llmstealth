import { findLevel } from "../catalog.js";
import { h } from "../dom.js";
import type { Ctx } from "../types.js";
import { button, hint, hints } from "../widgets.js";

export function pauseScreen(ctx: Ctx): HTMLElement {
  const level = ctx.pauseLevel ? findLevel(ctx.catalog, ctx.pauseLevel) : null;
  const chapter = level ? ctx.catalog.chapters.find((c) => c.id === level.chapterId) : null;
  const idx = chapter && level ? chapter.levels.indexOf(level) + 1 : 0;
  const sub = level && chapter ? `${level.title} · ${chapter.title}, level ${idx}` : "";
  const levelId = ctx.pauseLevel;
  return h(
    "section",
    { class: "screen center", role: "dialog", "aria-modal": "true", "aria-label": "Paused" },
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
  );
}
