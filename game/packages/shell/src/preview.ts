// Standalone preview: serves real story data and the real input bindings, with a fake game behind the pause menu.
import { ACTIONS, DEFAULT_BINDINGS } from "@llmstealth/input";
import { catalogFromStory } from "./catalog.js";
import { defaultSave, SAVE_KEY } from "./save.js";
import { mountShell } from "./shell.js";
import type { ScreenId } from "./types.js";

const STORY = "../../../content/story/";
const q = new URLSearchParams(location.search);

async function json(path: string): Promise<unknown> {
  const r = await fetch(STORY + path);
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}

async function main() {
  const manifest = (await json("manifest.json")) as { levels: { id: string; file?: string }[] };
  const files: Record<string, unknown> = {};
  await Promise.all(manifest.levels.filter((l) => l.file).map(async (l) => (files[l.id] = await json(l.file!))));
  const catalog = catalogFromStory(manifest, files);

  if (q.has("fresh")) localStorage.clear();
  if (q.has("demo")) {
    const s = defaultSave();
    s.progress["c1-l1"] = { cleared: true, stars: [true, true, true], bestTimeS: 74.2, gadgets: ["lockpick"] };
    s.progress["c1-l2"] = { cleared: true, stars: [true, true, false], bestTimeS: 151, gadgets: ["knockout"] };
    s.lastLevel = "c1-l3";
    s.checkpoint = { levelId: "c1-l3", checkpointId: "vault-door", tick: 4200, savedAt: "" };
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  }
  if (q.has("corrupt")) localStorage.setItem(SAVE_KEY, "{not json");
  if (q.get("input") === "pad") document.querySelector(".gl-shell")?.setAttribute("data-input", "pad");

  const game = document.getElementById("game")!;
  const screen = (q.get("screen") ?? "title") as ScreenId;
  const shell = mountShell(document.body, {
    catalog,
    bindings: DEFAULT_BINDINGS,
    actions: ACTIONS.map((a) => ({ id: a.id, label: a.label })),
    version: "0.14",
    now: () => "2026-12-17T21:40:00.000Z",
    start: screen === "pause" ? null : screen,
  });
  if (q.get("input") === "pad") document.querySelector(".gl-shell")?.setAttribute("data-input", "pad");

  const playing = (levelId: string) => {
    game.hidden = false;
    game.dataset.level = levelId;
  };
  shell.on("play", (e) => playing(e.levelId));
  shell.on("continue", (e) => playing(e.levelId));
  shell.on("quit", () => (game.hidden = true));
  shell.on("restart", (e) => e.levelId && playing(e.levelId));
  // Stand-in for the game's own pause key while a level runs.
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !shell.isOpen && game.dataset.level) shell.pause(game.dataset.level);
  });
  if (screen === "pause") {
    playing("c1-l2");
    shell.pause("c1-l2");
  }
  if (q.has("tab")) {
    for (let i = 0; i < Number(q.get("tab")); i++) document.querySelector(".gl-shell .layer > section")?.dispatchEvent(new CustomEvent("shell:tab", { detail: 1 }));
  }
  (window as unknown as { shell: typeof shell }).shell = shell;
}

void main();
