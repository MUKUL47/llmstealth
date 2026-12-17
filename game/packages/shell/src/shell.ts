import type { Catalog } from "./catalog.js";
import { h, icon } from "./dom.js";
import { Nav } from "./nav.js";
import { loadSave, recordRun, writeSave, type Checkpoint, type KeyValueStore, type LoadNotice, type RunResult, type SaveData, type Settings } from "./save.js";
import { creditsScreen, DEFAULT_CREDITS } from "./screens/credits.js";
import { levelsScreen } from "./screens/levels.js";
import { pauseScreen } from "./screens/pause.js";
import { settingsScreen } from "./screens/settings.js";
import { titleScreen } from "./screens/title.js";
import { CSS } from "./styles.js";
import type { Ctx, ScreenId, ShellEvents, ShellHandle, ShellOptions } from "./types.js";
import { button } from "./widgets.js";

const STYLE_ID = "gl-shell-style";

function memoryStore(): KeyValueStore {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

function defaultStore(): KeyValueStore {
  try {
    const ls = globalThis.localStorage;
    // Private modes can expose localStorage and still throw on write.
    ls.setItem("ghostledger.probe", "1");
    ls.removeItem("ghostledger.probe");
    return ls;
  } catch {
    return memoryStore();
  }
}

function backdrop(): HTMLElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 1280 720");
  svg.setAttribute("preserveAspectRatio", "xMidYMid slice");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML =
    '<defs><radialGradient id="glc" cx="0" cy="0.5" r="1"><stop offset="0" stop-color="#e0a24a" stop-opacity="0"/>' +
    '<stop offset=".15" stop-color="#e0a24a" stop-opacity=".22"/><stop offset=".55" stop-color="#e0a24a" stop-opacity=".16"/>' +
    '<stop offset="1" stop-color="#e0a24a" stop-opacity="0"/></radialGradient></defs>' +
    '<path class="wall" d="M560 96H1216V624H560ZM560 360H800M880 360H1216M880 96V250M880 330V360M1040 360V624"/>' +
    '<g class="cone"><path d="M1032 300L760 160A300 300 0 0 0 760 440Z" fill="url(#glc)"/></g>' +
    '<circle class="guard" cx="1032" cy="300" r="14"/><path d="M1032 300L1018 300" stroke="#d9677a" stroke-width="3"/>' +
    '<circle class="player" cx="640" cy="520" r="14"/>';
  return h("div", { class: "backdrop", "aria-hidden": "true" }, svg);
}

const NOTICES: Partial<Record<LoadNotice, [string, "warn" | "ok"]>> = {
  restoredBackup: ["Your save could not be read, so the last good copy was restored.", "warn"],
  reset: ["Your save could not be read and no copy was left, so a new one was started. The old data was kept aside.", "warn"],
  migrated: ["Save updated to the new format.", "ok"],
};

export function mountShell(host: HTMLElement, opts: ShellOptions): ShellHandle {
  if (!document.getElementById(STYLE_ID)) document.head.append(h("style", { id: STYLE_ID }, CSS));
  const store = opts.storage === null ? memoryStore() : (opts.storage ?? defaultStore());
  const loaded = loadSave(store);
  let save: SaveData = loaded.save;
  let catalog: Catalog = opts.catalog;
  let screen: ScreenId | null = null;
  let pauseLevel: string | null = null;
  // Each entry remembers the focused item, so Back lands where the player left.
  const stack: { screen: ScreenId; key: string | undefined }[] = [];
  // Loosely typed inside; the public on() keeps each event's payload type.
  const listeners = new Map<keyof ShellEvents, Set<(e: unknown) => void>>();
  let modal: { close(ok: boolean): void } | null = null;

  const root = h("div", { class: "gl-shell", "data-input": "kbd", hidden: true });
  const zoom = h("div", { class: "zoom" });
  const layer = h("div", { class: "layer" });
  zoom.append(backdrop(), layer);
  root.append(zoom);
  host.append(root);

  const emit = <K extends keyof ShellEvents>(ev: K, e: ShellEvents[K]) => {
    for (const fn of listeners.get(ev) ?? []) fn(e);
    if (ev === "play" || ev === "continue" || ev === "resume" || ev === "restart") hide();
    else if (ev === "quit") {
      pauseLevel = null;
      stack.length = 0;
      go("title");
    }
  };

  const persist = () => writeSave(store, save, true, opts.now);

  const applySettings = (s: Settings) => {
    root.style.setProperty("--txt", String(s.access.textScale));
    (zoom.style as CSSStyleDeclaration & { zoom: string }).zoom = String(s.display.uiScale);
    root.toggleAttribute("data-reduced-motion", s.access.reducedMotion);
    // The page-level flags are for the HUD and renderer, which live outside the shell.
    const de = document.documentElement.dataset;
    de.hcHud = String(s.access.highContrastHud);
    de.detectPalette = s.access.detectPalette;
    de.reducedMotion = String(s.access.reducedMotion);
    de.textScale = String(s.access.textScale);
  };

  const syncFullscreen = (want: boolean) => {
    const de = document.documentElement;
    if (want && !document.fullscreenElement) de.requestFullscreen?.().catch(() => undefined);
    else if (!want && document.fullscreenElement) document.exitFullscreen?.().catch(() => undefined);
  };
  const onFsChange = () => {
    const on = document.fullscreenElement !== null;
    if (on !== save.settings.display.fullscreen) {
      save = { ...save, settings: { ...save.settings, display: { ...save.settings.display, fullscreen: on } } };
      persist();
      emit("settings", save.settings);
      if (screen === "settings") render();
    }
  };
  document.addEventListener("fullscreenchange", onFsChange);

  const toast = (text: string, kind: "ok" | "warn" | "info" = "info") => {
    root.querySelector(".toast")?.remove();
    const t = h("div", { class: `toast ${kind}`, role: kind === "warn" ? "alert" : "status" }, icon(kind === "warn" ? "alert" : kind === "ok" ? "check" : "info"), h("span", {}, text));
    root.append(t);
    setTimeout(() => t.remove(), 5000);
  };

  const confirm: Ctx["confirm"] = (o) =>
    new Promise((resolve) => {
      const back = document.activeElement as HTMLElement | null;
      const wrap = h("div", { class: "modal-wrap", "data-modal": true });
      const close = (ok: boolean) => {
        wrap.remove();
        modal = null;
        back?.focus({ preventScroll: true });
        resolve(ok);
      };
      wrap.append(
        h(
          "div",
          { class: "modal", role: "alertdialog", "aria-modal": "true", "aria-label": o.title },
          h("h2", {}, o.title),
          h("p", {}, o.body),
          h(
            "div",
            { class: "row2" },
            button({ label: "Cancel", key: "m-cancel", autofocus: true, onClick: () => close(false) }),
            button({ label: o.ok, key: "m-ok", danger: o.danger, primary: !o.danger, onClick: () => close(true) }),
          ),
        ),
      );
      layer.append(wrap);
      modal = { close };
      nav.focusFirst(wrap);
    });

  // Getters, because a screen keeps its ctx while re-rendering parts of itself after each change.
  const ctx = (): Ctx => ({
    get catalog() {
      return catalog;
    },
    get save() {
      return save;
    },
    bindings: opts.bindings ?? null,
    actions: opts.actions ?? [],
    version: opts.version ?? "0.1",
    credits: opts.credits ?? DEFAULT_CREDITS,
    get pauseLevel() {
      return pauseLevel;
    },
    go: (s) => go(s),
    back: () => back(),
    emit,
    setSettings: (fn) => {
      const prevFull = save.settings.display.fullscreen;
      save = { ...save, settings: fn(save.settings) };
      persist();
      applySettings(save.settings);
      if (save.settings.display.fullscreen !== prevFull) syncFullscreen(save.settings.display.fullscreen);
      emit("settings", save.settings);
    },
    replaceSave: (s) => {
      save = s;
      persist();
      applySettings(save.settings);
      emit("settings", save.settings);
      render();
    },
    confirm,
    toast,
    rerender: () => render(),
  });

  const SCREENS: Record<ScreenId, (c: Ctx) => HTMLElement> = {
    title: titleScreen,
    levels: levelsScreen,
    settings: settingsScreen,
    credits: creditsScreen,
    pause: pauseScreen,
  };

  function render() {
    if (!screen) return;
    modal?.close(false);
    const el = SCREENS[screen](ctx());
    layer.replaceChildren(el);
    root.classList.toggle("in-game", pauseLevel !== null);
    root.dataset.screen = screen;
    nav.focusFirst(el);
  }

  function go(s: ScreenId) {
    if (screen && screen !== s) stack.push({ screen, key: (document.activeElement as HTMLElement | null)?.dataset.key });
    screen = s;
    if (root.hidden) {
      root.hidden = false;
      nav.start();
    }
    render();
    emit("open", { screen: s });
  }

  function back() {
    if (modal) return modal.close(false);
    if (screen === "pause") return emit("resume", {});
    const prev = stack.pop();
    if (prev) {
      screen = prev.screen;
      render();
      if (prev.key) layer.querySelector<HTMLElement>(`[data-key="${prev.key}"]`)?.focus({ preventScroll: true });
    }
  }

  function hide() {
    if (root.hidden) return;
    modal?.close(false);
    root.hidden = true;
    screen = null;
    stack.length = 0;
    nav.stop();
    layer.replaceChildren();
    for (const fn of listeners.get("close") ?? []) fn({});
  }

  const nav = new Nav(root, {
    back,
    tab: (step) => layer.firstElementChild?.dispatchEvent(new CustomEvent("shell:tab", { detail: step })),
    // Start mirrors the pause key: it closes pause, and does nothing elsewhere.
    menu: () => {
      if (screen === "pause" && !modal) emit("resume", {});
    },
  });

  applySettings(save.settings);
  if (opts.start !== null) go(opts.start ?? "title");
  const note = NOTICES[loaded.notice];
  if (note) toast(...note);

  return {
    show: (s) => {
      pauseLevel = null;
      stack.length = 0;
      screen = null;
      go(s);
    },
    pause: (levelId) => {
      pauseLevel = levelId;
      stack.length = 0;
      screen = null;
      go("pause");
    },
    hide,
    get isOpen() {
      return !root.hidden;
    },
    get screen() {
      return screen;
    },
    on: (ev, fn) => {
      let set = listeners.get(ev);
      if (!set) listeners.set(ev, (set = new Set()));
      const f = fn as (e: unknown) => void;
      set.add(f);
      return () => void set.delete(f);
    },
    get save() {
      return save;
    },
    get settings() {
      return save.settings;
    },
    recordRun: (run: RunResult) => {
      save = recordRun(save, run);
      persist();
    },
    setCheckpoint: (cp: Checkpoint | null) => {
      save = { ...save, checkpoint: cp, lastLevel: cp?.levelId ?? save.lastLevel };
      persist();
    },
    setCatalog: (c) => {
      catalog = c;
      render();
    },
    destroy: () => {
      nav.destroy();
      document.removeEventListener("fullscreenchange", onFsChange);
      root.remove();
    },
  };
}
