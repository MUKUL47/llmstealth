import { nextLevel } from "../catalog.js";
import { h, icon } from "../dom.js";
import { DIFFICULTIES } from "../save.js";
import type { Ctx } from "../types.js";
import { button, hint, hints, toggle } from "../widgets.js";
import { DIFFICULTY_TEXT } from "./settings.js";

// Asked once, on the first New contract (owner, critic round 2 Q2); both answers stay in Settings afterwards.
export function setupScreen(ctx: Ctx): HTMLElement {
  const next = nextLevel(ctx.catalog, ctx.save);
  const body = h("div", { class: "setup-body" });
  const render = () => {
    const keep = (document.activeElement as HTMLElement | null)?.dataset.key;
    const s = ctx.save.settings;
    const easy = s.game.difficulty === "easy";
    body.replaceChildren(
      h(
        "div",
        { class: "setup-diff", role: "radiogroup", "aria-label": "Difficulty" },
        DIFFICULTIES.map((d) => {
          const b = button({
            label: DIFFICULTY_TEXT[d].label,
            sub: DIFFICULTY_TEXT[d].sub,
            ico: d === s.game.difficulty ? "check" : "circle",
            key: `d-${d}`,
            autofocus: d === s.game.difficulty,
            onClick: () => {
              ctx.setSettings((x) => ({ ...x, game: { ...x.game, difficulty: d } }));
              render();
            },
          });
          b.setAttribute("role", "radio");
          b.setAttribute("aria-checked", String(d === s.game.difficulty));
          b.classList.toggle("on", d === s.game.difficulty);
          return b;
        }),
      ),
      toggle({
        label: "Show all guards",
        sub: easy ? "Always on in Easy: every guard through walls" : "See every guard through walls",
        key: "s-showall",
        value: easy || s.access.showAllGuards,
        onChange: (v) => {
          ctx.setSettings((x) => ({ ...x, access: { ...x.access, showAllGuards: v } }));
          render();
        },
      }),
      button({
        label: "Start",
        sub: next ? `${next.ref ? `${next.ref} · ` : ""}${next.title}` : "",
        ico: "play",
        primary: true,
        key: "s-start",
        onClick: () => {
          if (!next) return;
          ctx.setOnboarded();
          ctx.emit("play", { levelId: next.id });
        },
      }),
    );
    if (keep) body.querySelector<HTMLElement>(`[data-key="${keep}"]`)?.focus({ preventScroll: true });
  };
  render();
  return h(
    "section",
    { class: "screen center", "aria-label": "How do you want to play" },
    h(
      "div",
      { class: "dialog setup" },
      h("div", { class: "head" }, h("div", { class: "crumb" }, icon("gear"), "New contract"), h("h1", {}, "How do you want to play?"), h("p", {}, "You can change both later in Settings.")),
      body,
      hints(hint("Enter", 0, "Select"), hint("Escape", 1, "Back")),
    ),
  );
}
