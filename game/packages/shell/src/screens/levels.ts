import { formatTime, levelStates, type LevelState } from "../catalog.js";
import { h, icon, stars } from "../dom.js";
import type { Ctx } from "../types.js";
import { hint, hints } from "../widgets.js";

// Survives re-renders so returning from a level lands on the same chapter.
let currentChapter: string | null = null;

function levelCard(ctx: Ctx, st: LevelState, n: number): HTMLElement {
  const { level, lock } = st;
  const p = ctx.save.progress[level.id];
  const status =
    lock === "unavailable"
      ? h("span", { class: "badge" }, icon("clock"), "Coming later")
      : lock === "locked"
        ? h("span", { class: "badge" }, icon("lock"), "Locked")
        : st.cleared
          ? h("span", { class: "badge ok" }, icon("check"), "Cleared")
          : h("span", { class: "badge" }, icon("circle"), "New");
  const why =
    lock === "locked" && st.needs ? `Clear ${st.needs.title} to open` : lock === "unavailable" ? "Not built yet" : level.location;
  const goals =
    lock === "open"
      ? h(
          "ul",
          { class: "goals", "aria-label": "Star goals" },
          level.goals.map((g) => {
            const on = p?.stars[g.star - 1] === true;
            return h("li", { class: on ? "on" : "" }, icon("star"), h("span", {}, g.text), h("span", { class: "sr" }, on ? "earned" : "not earned"));
          }),
        )
      : null;
  const got = new Set(p?.badges ?? []);
  // Extras rows are built without badges, so treat a missing list as empty.
  const levelBadges = level.badges ?? [];
  const badges =
    lock === "open" && levelBadges.length > 0
      ? h(
          "ul",
          { class: "goals badges", "aria-label": "Badges" },
          // Unearned badges draw a hollow ring, not the check in another colour (U4-17).
          levelBadges.map((b) =>
            h(
              "li",
              { class: got.has(b.id) ? "on" : "", title: b.text },
              icon(got.has(b.id) ? "check" : "circle"),
              h("span", { class: "badge-name" }, b.name, b.text ? h("small", { class: "badge-cond" }, b.text) : null),
              h("span", { class: "sr" }, got.has(b.id) ? "earned" : "not earned"),
            ),
          ),
        )
      : null;
  const card = h(
    "button",
    {
      type: "button",
      class: "card",
      "data-focusable": true,
      "data-key": `lv-${level.id}`,
      "data-lock": lock,
      "aria-disabled": lock === "open" ? undefined : "true",
    },
    h("span", { class: "card-top" }, h("span", { class: "card-id" }, level.ref || `Level ${n}`), status),
    h("h3", {}, level.title),
    h("span", { class: "loc" }, why),
    goals,
    badges,
    h(
      "span",
      { class: "card-foot" },
      h("span", {}, stars(st.stars), `${st.stars}/3`),
      h("span", {}, icon("clock"), st.bestTimeS === null ? "Best --:--" : `Best ${formatTime(st.bestTimeS)}`),
    ),
  );
  card.addEventListener("click", () => {
    if (lock === "open") ctx.emit("play", { levelId: level.id });
  });
  return card;
}

export function levelsScreen(ctx: Ctx): HTMLElement {
  const states = levelStates(ctx.catalog, ctx.save);
  const chapters = ctx.catalog.chapters;
  if (!currentChapter || !chapters.some((c) => c.id === currentChapter)) {
    // Start on the chapter of the next thing to play.
    const firstOpen = states.find((s) => s.lock === "open" && !s.cleared) ?? states.filter((s) => s.lock === "open").pop();
    currentChapter = firstOpen?.level.chapterId ?? chapters[0]?.id ?? null;
  }
  const pane = h("div", { class: "chap-pane" });
  const chapButtons: HTMLElement[] = [];

  const showChapter = (id: string) => {
    currentChapter = id;
    const ch = chapters.find((c) => c.id === id);
    if (!ch) return;
    for (const b of chapButtons) b.setAttribute("aria-current", String(b.dataset.chapter === id));
    const lvls = states.filter((s) => s.level.chapterId === id);
    pane.replaceChildren(
      h("div", { class: "chap-head" }, h("h2", {}, ch.title), h("p", {}, ch.task)),
      h("div", { class: "levels" }, lvls.map((s, i) => levelCard(ctx, s, i + 1))),
    );
  };

  chapters.forEach((ch, i) => {
    const lv = states.filter((s) => s.level.chapterId === ch.id);
    const anyOpen = lv.some((s) => s.lock === "open");
    const earned = lv.reduce((a, s) => a + s.stars, 0);
    const b = h(
      "button",
      { type: "button", class: "btn chap", "data-focusable": true, "data-chapter": ch.id, "data-key": `ch-${ch.id}`, "data-autofocus": ch.id === currentChapter },
      h("span", { class: "num" }, String(i + 1).padStart(2, "0")),
      h("span", { class: "btn-label" }, h("span", {}, ch.title), h("span", { class: "btn-sub" }, anyOpen ? `${lv.filter((s) => s.cleared).length} of ${lv.filter((s) => s.lock !== "unavailable").length} cleared` : lv.some((s) => s.lock === "locked") ? "Locked" : "Coming later")),
      // Only built levels count toward the total, so a chapter never promises stars that cannot be earned yet.
      anyOpen ? h("span", { class: "chap-stars" }, icon("star"), `${earned}/${lv.filter((s) => s.lock !== "unavailable").length * 3}`) : icon("lock"),
    );
    // Moving focus onto a chapter shows it, so the pad needs no extra press before stepping right into its levels.
    b.addEventListener("focus", () => showChapter(ch.id));
    b.addEventListener("click", (e) => {
      showChapter(ch.id);
      // Enter or A (a click with no pointer, detail 0) plays the chapter's next level, so one press is enough (critic round 2 U32).
      if (e.detail === 0) {
        const lv = states.filter((s) => s.level.chapterId === ch.id && s.lock === "open");
        const pick = lv.find((s) => !s.cleared) ?? lv[0];
        if (pick) return ctx.emit("play", { levelId: pick.level.id });
      }
      (pane.querySelector('.card[data-lock="open"]') as HTMLElement | null)?.focus();
    });
    chapButtons.push(b);
  });
  if (currentChapter) showChapter(currentChapter);

  return h(
    "section",
    { class: "screen", "aria-label": "Level select" },
    h("div", { class: "head" }, h("div", { class: "crumb" }, icon("map"), "Contracts"), h("h1", {}, "Level select")),
    h("div", { class: "ls" }, h("nav", { class: "chapters", "aria-label": "Chapters" }, chapButtons), pane),
    hints(hint("Enter", 0, "Play"), hint("Escape", 1, "Back")),
  );
}
