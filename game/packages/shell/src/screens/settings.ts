import { storyLevels } from "../catalog.js";
import { h, icon } from "../dom.js";
import { bindingCells, controlCells } from "../glyphs.js";
import { DETECT_PALETTES } from "../palette.js";
import { DIFFICULTIES, defaultSave, defaultSettings, exportSave, importSave, SaveError, starCount, TEXT_SCALES, UI_SCALES, type Settings } from "../save.js";
import type { Ctx } from "../types.js";
import { DETECTION_ASSISTS, GAME_SPEEDS } from "../hud.js";
import { button, choice, hint, hints, slider, toggle } from "../widgets.js";

const TABS = [
  { id: "game", label: "Game", ico: "play" },
  { id: "audio", label: "Audio", ico: "sound" },
  { id: "controls", label: "Controls", ico: "pad" },
  { id: "access", label: "Accessibility", ico: "eye" },
  { id: "display", label: "Display", ico: "screen" },
  { id: "data", label: "Save data", ico: "save" },
] as const;
type TabId = (typeof TABS)[number]["id"];

let currentTab: TabId = "game";

const pct = (v: number) => `${Math.round(v * 100)}%`;

export const DIFFICULTY_TEXT = {
  easy: { label: "Easy", sub: "Slower spotting. Rewind 10 s when caught, stars kept" },
  normal: { label: "Normal", sub: "Rewind 10 s when caught; a rewind costs the ghost star" },
  hard: { label: "Hard", sub: "Faster spotting. No rewind: caught means restart" },
} as const;

function gameTab(ctx: Ctx, set: (fn: (s: Settings) => Settings) => void): HTMLElement[] {
  const d = ctx.save.settings.game.difficulty;
  const a = ctx.save.settings.assist;
  return [
    choice({
      label: "Difficulty",
      sub: `${DIFFICULTY_TEXT[d].sub}. Applies from the next start or restart`,
      key: "g-diff",
      value: d,
      options: DIFFICULTIES.map((v) => ({ value: v, label: DIFFICULTY_TEXT[v].label })),
      onChange: (v) => set((s) => ({ ...s, game: { ...s.game, difficulty: v } })),
    }),
    // Celeste-style help for one specific need, without a lower difficulty; the receipt only gets a stamp (UI-16).
    h("div", { class: "group-title" }, "Assist"),
    choice({
      label: "Detection speed",
      sub: "How fast guards fill their notice meter. Applies from the next start",
      key: "g-detect",
      value: a.detection,
      options: DETECTION_ASSISTS.map((v) => ({ value: v as number, label: pct(v) })),
      onChange: (v) => set((s) => ({ ...s, assist: { ...s.assist, detection: v } })),
    }),
    choice({
      label: "Game speed",
      sub: "Everything runs slower, you included",
      key: "g-speed",
      value: a.gameSpeed,
      options: GAME_SPEEDS.map((v) => ({ value: v as number, label: pct(v) })),
      onChange: (v) => set((s) => ({ ...s, assist: { ...s.assist, gameSpeed: v } })),
    }),
    toggle({ label: "Rewinds keep stars", sub: "A rewind never costs the ghost star", key: "g-keep", value: a.keepStars, onChange: (v) => set((s) => ({ ...s, assist: { ...s.assist, keepStars: v } })) }),
    h("p", { class: "note" }, icon("info"), "Slower detection, slower game speed or kept stars add a small \u201cassisted\u201d stamp to the receipt. Nothing else changes."),
  ];
}

function audioTab(ctx: Ctx, set: (fn: (s: Settings) => Settings) => void): HTMLElement[] {
  const a = ctx.save.settings.audio;
  const vol = (key: "master" | "music" | "sfx", label: string, sub: string) =>
    slider({ label, sub, key: `a-${key}`, value: a[key], disabled: a.muted, onChange: (v) => set((s) => ({ ...s, audio: { ...s.audio, [key]: v } })) });
  return [
    vol("master", "Master volume", "Everything at once"),
    vol("music", "Music", "Score and stingers"),
    vol("sfx", "Sound effects", "Steps, doors, guards, gadgets"),
    toggle({ label: "Mute all", sub: "Silences the game, keeps the levels above", key: "a-mute", value: a.muted, onChange: (v) => set((s) => ({ ...s, audio: { ...s.audio, muted: v } })) }),
    toggle({ label: "Headphones (3D sound)", sub: "Hear above, below and behind; for headphones only", key: "a-phones", value: a.headphones, onChange: (v) => set((s) => ({ ...s, audio: { ...s.audio, headphones: v } })) }),
    toggle({ label: "Approach cue", sub: "A soft rising note when an unseen guard closes in", key: "a-approach", value: a.approachCue, onChange: (v) => set((s) => ({ ...s, audio: { ...s.audio, approachCue: v } })) }),
  ];
}

// Shared with the pause card, so both tables are the same one.
export function controlsTable(ctx: Ctx): HTMLElement | null {
  const rowsOf = (): { label: string; c: { keys: HTMLElement[]; pad: HTMLElement[] } }[] => {
    if (ctx.controls) return ctx.controls.map((r) => ({ label: r.label, c: controlCells(r) }));
    const b = ctx.bindings;
    return b ? ctx.actions.map((a) => ({ label: a.label, c: bindingCells(b, a.id) })) : [];
  };
  const list = rowsOf();
  if (list.length === 0) return null;
  const rows = list
    .filter(({ c }) => c.keys.length + c.pad.length > 0)
    .map(({ label, c }) =>
      h(
        "tr",
        {},
        h("td", {}, label),
        h("td", {}, h("span", {}, c.keys.length ? c.keys : "—")),
        h("td", {}, h("span", {}, c.pad.length ? c.pad : "—")),
      ),
    );
  // Focusable wrapper so keyboard and pad users can reach (and scroll) the table.
  return h(
    "div",
    { "data-focusable": true, tabindex: "0", "data-key": "c-table", "aria-label": "Current controls", style: "border-radius:10px" },
    h("table", { class: "binds" }, h("thead", {}, h("tr", {}, h("th", {}, "Action"), h("th", {}, "Keyboard"), h("th", {}, "Gamepad"))), h("tbody", {}, rows)),
  );
}

function controlsTab(ctx: Ctx): HTMLElement[] {
  const table = controlsTable(ctx);
  if (!table) return [h("p", { class: "note" }, icon("info"), "Bindings appear here once the game passes them in.")];
  return [
    table,
    h("p", { class: "note" }, icon("info"), "Rebinding comes in a later update. Crouch, run and sneak can switch to toggle under Accessibility."),
  ];
}

function accessTab(ctx: Ctx, set: (fn: (s: Settings) => Settings) => void): HTMLElement[] {
  const x = ctx.save.settings.access;
  const upd = (patch: Partial<Settings["access"]>) => set((s) => ({ ...s, access: { ...s.access, ...patch } }));
  const holdOpts = [
    { value: "hold" as const, label: "Hold" },
    { value: "toggle" as const, label: "Toggle" },
  ];
  const pal = DETECT_PALETTES[x.detectPalette];
  const swatch = h(
    "span",
    { class: "swatches", "aria-hidden": "true" },
    h("span", { class: "sw", style: `color:${pal.suspicious}` }, h("i", {}, "?")),
    h("span", { class: "sw", style: `color:${pal.alert}` }, h("i", {}, "!")),
  );
  return [
    h("div", { class: "group-title" }, "Reading"),
    choice({ label: "Text size", sub: "Menus and HUD text", key: "x-text", value: x.textScale, options: TEXT_SCALES.map((v) => ({ value: v as number, label: v === 1 ? "Normal" : v < 1.2 ? "Large" : "Largest" })), onChange: (v) => upd({ textScale: v }) }),
    toggle({ label: "Sound captions", sub: "Doors, a coin landing, the alarm: as text with a direction", key: "x-sndcap", value: x.soundCaptions, onChange: (v) => upd({ soundCaptions: v }) }),
    toggle({ label: "Bark subtitles", sub: "Guard lines and radio chatter in the caption line too", key: "x-subs", value: x.subtitles, onChange: (v) => upd({ subtitles: v }) }),
    toggle({ label: "High-contrast HUD", sub: "Solid panels and brighter outlines in play", key: "x-hc", value: x.highContrastHud, onChange: (v) => upd({ highContrastHud: v }) }),
    choice({
      label: "Detection colours",
      sub: "Suspicious and alert marks; the ? and ! shapes stay either way",
      key: "x-pal",
      value: x.detectPalette,
      extra: swatch,
      options: [
        { value: "default" as const, label: "Standard" },
        { value: "cbSafe" as const, label: "Colour-blind safe" },
      ],
      onChange: (v) => upd({ detectPalette: v }),
    }),
    toggle({
      label: "Show all guards",
      sub: ctx.save.settings.game.difficulty === "easy" ? "Always on in Easy. Every guard through walls" : "See every guard through walls",
      key: "x-showall",
      value: x.showAllGuards,
      onChange: (v) => upd({ showAllGuards: v }),
    }),
    h("div", { class: "group-title" }, "Motion and input"),
    toggle({ label: "Reduced motion", sub: "No sweeps, pulses or screen shake", key: "x-motion", value: x.reducedMotion, onChange: (v) => upd({ reducedMotion: v }) }),
    choice({ label: "Crouch", sub: "Hold the button, or press once to switch", key: "x-crouch", value: x.crouchMode, options: holdOpts, onChange: (v) => upd({ crouchMode: v }) }),
    choice({ label: "Run", sub: "Hold the button, or press once to switch", key: "x-run", value: x.runMode, options: holdOpts, onChange: (v) => upd({ runMode: v }) }),
    choice({ label: "Sneak", sub: "Hold the key, or press once to switch", key: "x-sneak", value: x.sneakMode, options: holdOpts, onChange: (v) => upd({ sneakMode: v }) }),
    h("div", { class: "group-title" }, "Tips"),
    button({
      label: "Reset tips",
      sub: `Show every first-time tip again (${ctx.save.tips.length} seen)`,
      ico: "restart",
      key: "x-tips",
      onClick: () => {
        ctx.resetTips();
        ctx.toast("Tips will show again", "ok");
        ctx.rerender();
      },
    }),
  ];
}

function displayTab(ctx: Ctx, set: (fn: (s: Settings) => Settings) => void): HTMLElement[] {
  const d = ctx.save.settings.display;
  return [
    toggle({ label: "Fullscreen", sub: "Esc leaves fullscreen in most browsers", key: "d-full", value: d.fullscreen, onChange: (v) => set((s) => ({ ...s, display: { ...s.display, fullscreen: v } })) }),
    choice({ label: "UI scale", sub: "Size of menus and HUD panels", key: "d-scale", value: d.uiScale, options: UI_SCALES.map((v) => ({ value: v as number, label: pct(v) })), onChange: (v) => set((s) => ({ ...s, display: { ...s.display, uiScale: v } })) }),
  ];
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = h("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function dataTab(ctx: Ctx): HTMLElement[] {
  const s = ctx.save;
  const levels = storyLevels(ctx.catalog);
  const cleared = levels.filter((l) => s.progress[l.id]?.cleared).length;
  const earned = levels.reduce((a, l) => a + starCount(s.progress[l.id]), 0);
  const file = h("input", { type: "file", accept: "application/json,.json", hidden: true, "aria-hidden": "true" });
  file.addEventListener("change", async () => {
    const f = file.files?.[0];
    file.value = "";
    if (!f) return;
    try {
      const next = importSave(await f.text());
      if (await ctx.confirm({ title: "Replace this save?", body: "Your current progress and settings are replaced by the file.", ok: "Replace", danger: true })) {
        ctx.replaceSave(next);
        ctx.toast("Save imported", "ok");
      }
    } catch (e) {
      ctx.toast(e instanceof SaveError ? `Could not import: ${e.message}` : "Could not import that file", "warn");
    }
  });
  return [
    h(
      "div",
      { class: "panel", style: "display:grid;gap:4px" },
      h("div", { class: "panel-title" }, "This save"),
      h("div", {}, `${cleared} of ${levels.filter((l) => l.playable).length} levels cleared · ${earned} stars`),
      h("div", { class: "note" }, `Schema v${s.version}${s.savedAt ? ` · saved ${s.savedAt.slice(0, 16).replace("T", " ")} UTC` : ""}`),
    ),
    button({ label: "Export save", sub: "Download it as a JSON file", ico: "download", key: "s-export", onClick: () => download("ghost-ledger-save.json", exportSave(ctx.save)) }),
    button({ label: "Import save", sub: "Load a JSON file exported before", ico: "upload", key: "s-import", onClick: () => file.click() }),
    button({
      label: "Reset settings",
      sub: "Difficulty, audio, accessibility and display back to defaults",
      ico: "restart",
      key: "s-defaults",
      onClick: async () => {
        if (await ctx.confirm({ title: "Reset settings?", body: "Progress stays. Only settings change.", ok: "Reset" })) ctx.setSettings(() => defaultSettings());
      },
    }),
    button({
      label: "Erase progress",
      sub: "Stars, best times, gadgets and checkpoint",
      ico: "alert",
      danger: true,
      key: "s-erase",
      onClick: async () => {
        if (await ctx.confirm({ title: "Erase all progress?", body: "This cannot be undone. Export first if you may want it back.", ok: "Erase", danger: true })) {
          ctx.replaceSave({ ...defaultSave(), settings: ctx.save.settings });
          ctx.toast("Progress erased", "ok");
        }
      },
    }),
    file,
  ];
}

export function settingsScreen(ctx: Ctx): HTMLElement {
  const body = h("div", { class: "set", role: "tabpanel" });
  const tabRow = h("div", { class: "tabs", role: "tablist", "aria-label": "Settings sections" });

  const set = (fn: (s: Settings) => Settings) => {
    ctx.setSettings(fn);
    render();
  };

  const render = () => {
    const keep = (document.activeElement as HTMLElement | null)?.dataset.key;
    tabRow.replaceChildren(
      h("span", { class: "tab-hint hint-kbd" }, h("span", { class: "glyph" }, "Q")),
      h("span", { class: "tab-hint hint-pad" }, h("span", { class: "glyph glyph-pad" }, "L bumper")),
      ...TABS.map((t) => {
        const b = h(
          "button",
          { type: "button", class: "tab", role: "tab", "data-focusable": true, "data-key": `tab-${t.id}`, "aria-selected": String(t.id === currentTab), "data-autofocus": t.id === currentTab },
          icon(t.ico),
          t.label,
        );
        b.addEventListener("click", () => {
          currentTab = t.id;
          render();
        });
        return b;
      }),
      h("span", { class: "tab-hint hint-kbd" }, h("span", { class: "glyph" }, "E")),
      h("span", { class: "tab-hint hint-pad" }, h("span", { class: "glyph glyph-pad" }, "R bumper")),
    );
    const items =
      currentTab === "game" ? gameTab(ctx, set) : currentTab === "audio" ? audioTab(ctx, set) : currentTab === "controls" ? controlsTab(ctx) : currentTab === "access" ? accessTab(ctx, set) : currentTab === "display" ? displayTab(ctx, set) : dataTab(ctx);
    body.replaceChildren(...items);
    if (keep) (root.querySelector(`[data-key="${keep}"]`) as HTMLElement | null)?.focus({ preventScroll: true });
  };

  const root = h(
    "section",
    { class: "screen", "aria-label": "Settings" },
    h("div", { class: "head" }, h("div", { class: "crumb" }, icon("gear"), ctx.pauseLevel ? "Paused" : "Options"), h("h1", {}, "Settings")),
    tabRow,
    body,
    hints(hint("Enter", 0, "Select"), hint("←→", "D-pad ←→", "Adjust"), hint("Escape", 1, "Back")),
  );
  root.addEventListener("shell:tab", (e) => {
    const i = TABS.findIndex((t) => t.id === currentTab);
    currentTab = TABS[(i + (e as CustomEvent<number>).detail + TABS.length) % TABS.length]!.id;
    render();
    (root.querySelector(`[data-key="tab-${currentTab}"]`) as HTMLElement | null)?.focus();
  });
  render();
  return root;
}
