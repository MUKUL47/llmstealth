import { h, icon } from "../dom.js";
import type { CreditLine, Ctx } from "../types.js";
import { button, hint, hints } from "../widgets.js";

export const DEFAULT_CREDITS: CreditLine[] = [
  { role: "Game", text: "Ghost Ledger, an original top-down stealth game" },
  { role: "Design and story", text: "The Ghost Ledger team" },
  { role: "Art and UI", text: "Flat plan style, drawn in code from the art pack tokens" },
  { role: "Sound", text: "Synthesised at run time with Web Audio" },
  { role: "Built with", text: "TypeScript, Canvas 2D, Vite" },
  { role: "Type", text: "Your system's UI and mono fonts" },
  { role: "Thanks", text: "Everyone who playtested a night shift" },
];

export function creditsScreen(ctx: Ctx): HTMLElement {
  return h(
    "section",
    { class: "screen center", "aria-label": "Credits" },
    h(
      "div",
      { class: "credits" },
      h("div", { class: "head" }, h("div", { class: "crumb" }, icon("info"), "About"), h("h1", {}, "Credits")),
      h("dl", { class: "panel", style: "padding:20px 24px" }, ctx.credits.map((c) => [h("dt", {}, c.role), h("dd", {}, c.text)])),
      h("div", { style: "max-width:200px" }, button({ label: "Back", ico: "back", autofocus: true, key: "back", onClick: () => ctx.back() })),
      hints(hint("Escape", 1, "Back")),
    ),
  );
}
