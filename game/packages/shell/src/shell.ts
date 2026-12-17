import type { Catalog } from "./catalog.js";
import { h, icon } from "./dom.js";
import { Nav } from "./nav.js";
import { closesShell } from "./flow.js";
import { backFallback } from "./hud.js";
import { setupScreen } from "./screens/setup.js";
import { loadSave, markTip, recordRun, resetTips, writeSave, type Checkpoint, type KeyValueStore, type LoadNotice, type RunResult, type SaveData, type Settings } from "./save.js";
import { creditsScreen, DEFAULT_CREDITS } from "./screens/credits.js";
import { levelsScreen } from "./screens/levels.js";
import { pauseScreen } from "./screens/pause.js";
import { briefingScreen, caughtScreen, debriefScreen, documentScreen, type DebriefPayload } from "./screens/story.js";
import { mapStill } from "./mapstill.js";
import { debriefView, type DocumentView } from "./story.js";
import { nextAfter } from "./catalog.js";
import { settingsScreen } from "./screens/settings.js";
import { titleScreen } from "./screens/title.js";
import { CSS } from "./styles.js";
import type { Ctx, OverlayId, PauseInfo, ScreenId, ShellEvents, ShellHandle, ShellOptions } from "./types.js";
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

const OVERLAYS: ReadonlySet<ScreenId> = new Set<OverlayId>(["pause", "briefing", "document", "debrief", "caught"]);
// Screens any key dismisses; they hold no choices. The briefing is not one: a player backing out with Escape must not
// start the mission (critic round 2 U26), so it begins on Enter, Space or A only.
const ANY_KEY: ReadonlySet<ScreenId> = new Set<ScreenId>(["document"]);
const MODIFIERS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Tab"]);
// Keeps a key still held from the previous screen (or a fast double press) from skipping the briefing unread.
const ANY_KEY_GRACE_MS = 350;

function mapBackdrop(map: unknown, reducedMotion: boolean): HTMLElement {
  const plan = h("div", { class: "plan" });
  plan.innerHTML = mapStill(map, { sweep: reducedMotion ? "still" : true, labels: false, key: "bd" });
  return h("div", { class: "backdrop map", "aria-hidden": "true" }, plan);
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
  let payload: unknown = null;
  let armed = false;
  let armTimer: ReturnType<typeof setTimeout> | undefined;
  let docDone: (() => void) | null = null;
  let pauseInfo: PauseInfo | null = null;
  let intel: DocumentView[] = [];
  const intelSeen = new Set<string>();
  // Lantern lines that came while no one could read them (a menu or the end beat): kept for the pause card (U3-3).
  let radioLog: string[] = [];
  // Side cards raised under a shell screen wait for it to close instead of drawing over it (U3-3).
  let cardQueue: { doc: DocumentView; ms: number }[] = [];
  // Counts screens opened, so emit() can tell whether a listener opened one.
  let opens = 0;
  // Each entry remembers the focused item, so Back lands where the player left.
  const stack: { screen: ScreenId; key: string | undefined }[] = [];
  // Loosely typed inside; the public on() keeps each event's payload type.
  const listeners = new Map<keyof ShellEvents, Set<(e: unknown) => void>>();
  let modal: { close(ok: boolean): void } | null = null;

  const root = h("div", { class: "gl-shell", "data-input": "kbd", hidden: true });
  const zoom = h("div", { class: "zoom" });
  const layer = h("div", { class: "layer" });
  zoom.append(opts.backdropMap ? mapBackdrop(opts.backdropMap, loaded.save.settings.access.reducedMotion) : backdrop(), layer);
  root.append(zoom);
  // Toasts outlive the overlay that raised them ("Intel added" shows after the document closes), so they get their own root.
  const float = h("div", { class: "gl-shell gl-float", "aria-live": "polite" });
  host.append(root, float);
  // Scroll cue (U3-8): a fade and chevron while more is below, on the page and on the pause card's tab body.
  const cue = h("div", { class: "more-cue", "aria-hidden": "true" }, icon("chevD"), "more");
  root.append(cue);
  const hasMore = (el: HTMLElement) => el.scrollHeight - el.scrollTop - el.clientHeight > 4;
  const updateMore = () => {
    if (root.hidden) return;
    root.toggleAttribute("data-more", hasMore(zoom));
    layer.querySelectorAll<HTMLElement>(".pause-body").forEach((el) => el.toggleAttribute("data-more", hasMore(el)));
  };
  root.addEventListener("scroll", updateMore, true);
  addEventListener("resize", updateMore);
  new MutationObserver(() => requestAnimationFrame(updateMore)).observe(layer, { childList: true, subtree: true });

  const emit = <K extends keyof ShellEvents>(ev: K, e: ShellEvents[K]) => {
    // A key and the click it triggers can both land on Begin; the level must start once.
    if (ev === "begin" && (screen !== "briefing" || !armed)) return;
    const before = opens;
    for (const fn of listeners.get(ev) ?? []) fn(e);
    if (closesShell(ev, opens !== before)) hide();
    else if (ev === "quit") {
      pauseLevel = null;
      stack.length = 0;
      screen = null;
      go((e as ShellEvents["quit"]).to ?? "title");
    }
  };

  const persist = () => writeSave(store, save, true, opts.now);

  const applySettings = (s: Settings) => {
    root.style.setProperty("--txt", String(s.access.textScale));
    float.style.setProperty("--txt", String(s.access.textScale));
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

  const toast = (text: string, kind: "ok" | "warn" | "info" = "info", title?: string, run = false) => {
    float.querySelector(".toast")?.remove();
    const body = title ? h("span", { class: "toast-body" }, h("small", {}, title), h("span", {}, text)) : h("span", {}, text);
    const t = h("div", { class: `toast ${kind}${run ? " run" : ""}`, role: kind === "warn" ? "alert" : "status" }, icon(kind === "warn" ? "alert" : kind === "ok" ? "check" : title ? "card" : "info"), body);
    float.append(t);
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
    controls: opts.controls ?? null,
    get intel() {
      return intel;
    },
    get radioLog() {
      return radioLog;
    },
    get pauseInfo() {
      return pauseInfo;
    },
    version: opts.version ?? "0.1",
    credits: opts.credits ?? DEFAULT_CREDITS,
    get pauseLevel() {
      return pauseLevel;
    },
    get payload() {
      return payload;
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
    setOnboarded: () => {
      save = { ...save, onboarded: true };
      persist();
    },
    resetTips: () => {
      save = resetTips(save);
      persist();
    },
  });

  const SCREENS: Record<ScreenId, (c: Ctx) => HTMLElement> = {
    title: titleScreen,
    setup: setupScreen,
    levels: levelsScreen,
    settings: settingsScreen,
    credits: creditsScreen,
    pause: pauseScreen,
    briefing: briefingScreen,
    document: documentScreen,
    debrief: debriefScreen,
    caught: caughtScreen,
  };

  function render() {
    if (!screen) return;
    modal?.close(false);
    const el = SCREENS[screen](ctx());
    layer.replaceChildren(el);
    root.classList.toggle("in-game", pauseLevel !== null || OVERLAYS.has(screen));
    root.dataset.screen = screen;
    nav.focusFirst(el);
  }

  function go(s: ScreenId) {
    opens++;
    if (screen && screen !== s) stack.push({ screen, key: (document.activeElement as HTMLElement | null)?.dataset.key });
    screen = s;
    if (root.hidden) {
      root.hidden = false;
      // The page hides its HUD under any shell screen (critic round 2 U8).
      document.documentElement.dataset.shellOpen = "true";
      nav.start();
    }
    armed = false;
    clearTimeout(armTimer);
    armTimer = setTimeout(() => (armed = true), ANY_KEY_GRACE_MS);
    render();
    emit("open", { screen: s });
  }

  function closeDocument() {
    if (screen !== "document") return;
    const d = payload as DocumentView;
    const done = docDone;
    docDone = null;
    hide();
    // Intel is added once per run; reading the same paper again must not announce it again.
    if (d.intel && !intelSeen.has(d.intel.text)) {
      intelSeen.add(d.intel.text);
      toast(d.intel.text, "info", `Intel added · ${d.intel.ref}`);
    }
    emit("documentClosed", { id: d.id });
    done?.();
  }

  function back() {
    if (screen) emit("sound", { id: "ui.back" });
    if (modal) return modal.close(false);
    if (screen === "pause") return emit("resume", {});
    if (screen === "briefing") return emit("quit", { levelId: (payload as { levelId: string }).levelId, to: "levels" });
    if (screen === "document") return closeDocument();
    if (screen === "caught") {
      const c = payload as { levelId: string; canRewind: boolean };
      if (c.canRewind) emit("rewind", { levelId: c.levelId });
      else if ((c as { checkpointLabel?: string }).checkpointLabel) emit("checkpoint", { levelId: c.levelId });
      return;
    }
    // The debrief has no "back"; Esc lands on the way out instead of doing nothing (U3-17).
    if (screen === "debrief") return void layer.querySelector<HTMLElement>('[data-key="levels"]')?.focus({ preventScroll: true });
    const prev = stack.pop();
    if (prev) {
      screen = prev.screen;
      render();
      if (prev.key) layer.querySelector<HTMLElement>(`[data-key="${prev.key}"]`)?.focus({ preventScroll: true });
      return;
    }
    // Play clears the stack, so after a finished contract Level select had nothing under it (U3-1).
    if (backFallback(screen, true) === "title") {
      screen = null;
      go("title");
    }
  }

  function settleDoc() {
    const d = docDone;
    docDone = null;
    d?.();
  }

  function hide() {
    settleDoc();
    if (root.hidden) return;
    modal?.close(false);
    root.hidden = true;
    document.documentElement.dataset.shellOpen = "false";
    screen = null;
    stack.length = 0;
    nav.stop();
    layer.replaceChildren();
    for (const fn of listeners.get("close") ?? []) fn({});
    const queued = cardQueue;
    cardQueue = [];
    for (const c of queued) showCard(c.doc, c.ms);
  }

  // Cards and Lantern's toasts belong to the run; a menu after it must not show them (U3-3).
  function clearRunCards() {
    cardQueue = [];
    float.querySelectorAll(".side-card, .toast.radio, .toast.run").forEach((el) => el.remove());
  }

  function showCard(doc: DocumentView, ms: number) {
    float.querySelector(".side-card")?.remove();
    const card = h(
      "aside",
      { class: "side-card paper", role: "status" },
      h("div", { class: "side-head" }, icon(doc.kind === "terminal" ? "screen" : "card"), h("span", {}, doc.label)),
      doc.title ? h("b", {}, doc.title) : null,
      h("p", {}, doc.text),
      h("small", {}, "Kept under Pause, Intel"),
    );
    float.append(card);
    setTimeout(() => card.remove(), ms);
  }

  const nav = new Nav(root, {
    back,
    tab: (step) => layer.firstElementChild?.dispatchEvent(new CustomEvent("shell:tab", { detail: step })),
    // Start mirrors the pause key: it closes pause, and does nothing elsewhere.
    moved: () => emit("sound", { id: "ui.move" }),
    menu: () => {
      if (screen === "pause" && !modal) emit("resume", {});
      else if (screen === "briefing" && !modal) emit("begin", { levelId: (payload as { levelId: string }).levelId });
      else if (screen && ANY_KEY.has(screen)) back();
    },
  });

  // After Nav's own listener, so arrows and Escape are already handled; this catches every other key.
  const onAnyKey = (e: KeyboardEvent) => {
    if (root.hidden || !screen || modal || e.repeat || MODIFIERS.has(e.key)) return;
    if (screen === "caught" && (e.key === "l" || e.key === "L")) {
      e.preventDefault();
      return emit("quit", { levelId: (payload as { levelId: string }).levelId, to: "levels" });
    }
    if (!ANY_KEY.has(screen) || !armed) return;
    e.preventDefault();
    e.stopPropagation();
    back();
  };
  addEventListener("keydown", onAnyKey, true);
  // Footer hints double as buttons for mouse users; only Back has a meaning everywhere.
  layer.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    const k = t.closest<HTMLElement>("[data-hint]")?.dataset.hint;
    if (k === "Escape") back();
    else if (t.closest("[data-focusable]")) emit("sound", { id: "ui.confirm" });
  });

  const openOverlay = (s: OverlayId, data: unknown) => {
    modal?.close(false);
    if (s !== "document") settleDoc();
    payload = data;
    stack.length = 0;
    screen = null;
    go(s);
  };

  applySettings(save.settings);
  if (opts.start !== null) go(opts.start ?? "title");
  const note = NOTICES[loaded.notice];
  if (note) toast(...note);

  return {
    show: (s) => {
      settleDoc();
      clearRunCards();
      pauseLevel = null;
      stack.length = 0;
      screen = null;
      go(s);
    },
    pause: (levelId, info) => {
      pauseLevel = levelId;
      pauseInfo = info ?? null;
      stack.length = 0;
      screen = null;
      go("pause");
    },
    brief: (b) => {
      pauseLevel = b.levelId;
      intel = [];
      radioLog = [];
      intelSeen.clear();
      clearRunCards();
      openOverlay("briefing", b);
    },
    readDocument: (doc) => {
      // Read papers stay in Intel for the rest of the run (U4-5).
      if (!intel.some((d) => d.id === doc.id)) intel = [...intel, doc];
      // A second pickup while one is open replaces it; the first caller still gets its promise settled.
      settleDoc();
      return new Promise<void>((resolve) => {
        docDone = resolve;
        openOverlay("document", doc);
      });
    },
    debrief: (run) => {
      const view = debriefView(run);
      if (run.record !== false) {
        save = recordRun(save, { levelId: run.levelId, stars: view.earned, timeS: view.timeS, badges: view.badges.map((b) => b.id) });
        persist();
      }
      const next = nextAfter(catalog, save, run.levelId);
      pauseLevel = run.levelId;
      openOverlay("debrief", { view, next } satisfies DebriefPayload);
      // Timed to the receipt's CSS: it prints over 1.1 s, then the PAID stamp lands at 1.2 s.
      const rows = layer.querySelectorAll(".rcpt .li").length;
      for (let i = 0; i < rows; i++) setTimeout(() => screen === "debrief" && emit("sound", { id: "ui.tally" }), (i * 1100) / Math.max(1, rows));
      setTimeout(() => screen === "debrief" && emit("sound", { id: "ui.stamp" }), 1200);
      return view;
    },
    caught: (c) => {
      pauseLevel = c.levelId;
      openOverlay("caught", c);
    },
    // The host's toasts belong to the run: hidden under any overlay and dropped with the run's cards (U3-3).
    toast: (text, kind, title) => toast(text, kind, title, true),
    sideCard: (doc, ms = 4000) => {
      if (!intel.some((d) => d.id === doc.id)) intel = [...intel, doc];
      if (!root.hidden) cardQueue = [...cardQueue.filter((c) => c.doc.id !== doc.id), { doc, ms }];
      else showCard(doc, ms);
    },
    radio: (text, shown) => {
      if (!radioLog.includes(text)) radioLog = [...radioLog, text];
      if (shown && root.hidden) {
        float.querySelector(".toast")?.remove();
        const t = h("div", { class: "toast info radio", role: "status" }, icon("lantern"), h("span", { class: "toast-body" }, h("small", {}, "Lantern · radio"), h("span", {}, text)));
        float.append(t);
        setTimeout(() => t.remove(), 6000);
      }
    },
    clearRunCards,
    resetTips: () => {
      save = resetTips(save);
      persist();
    },
    markIntroSeen: () => {
      save = { ...save, introSeen: true };
      persist();
    },
    tipSeen: (id) => save.tips.includes(id),
    markTip: (id) => {
      save = markTip(save, id);
      persist();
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
      // The title's Continue names the checkpoint.
      if (screen === "title") render();
    },
    setCatalog: (c) => {
      catalog = c;
      render();
    },
    destroy: () => {
      removeEventListener("resize", updateMore);
      delete document.documentElement.dataset.shellOpen;
      nav.destroy();
      removeEventListener("keydown", onAnyKey, true);
      float.remove();
      document.removeEventListener("fullscreenchange", onFsChange);
      root.remove();
    },
  };
}
