// Standalone preview: serves real story data, maps and input bindings, with a map still standing in for the game.
import { ACTIONS, DEFAULT_BINDINGS } from "@llmstealth/input";
import { mapStill } from "./mapstill.js";
import { defaultSave, SAVE_KEY } from "./save.js";
import { mountShell } from "./shell.js";
import { storyCatalog, storyDocument, storyLevel, type CaughtCause, type StyleVariant } from "./story.js";
import type { ScreenId } from "./types.js";

const STORY = "../../../content/story/";
const MAPS = "../../maps/";
const q = new URLSearchParams(location.search);
// Levels the game has maps for (apps/web LEVEL_SOURCES); the rest show as not built.
const BUILT = new Set(["harbour-4", "c1-l1", "c1-l2", "c1-l3"]);

async function json(path: string): Promise<unknown> {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}

async function main() {
  const manifest = (await json(STORY + "manifest.json")) as { levels: { id: string; file?: string }[]; prologue?: { id: string; mission: string } };
  const [strings, docs] = await Promise.all([json(STORY + "strings/en.json"), json(STORY + "documents.json")]);
  const levels: Record<string, unknown> = {};
  await Promise.all(manifest.levels.filter((l) => l.file).map(async (l) => (levels[l.id] = await json(STORY + l.file!))));
  const missions: Record<string, unknown> = {};
  if (manifest.prologue) missions[manifest.prologue.id] = await json(STORY + manifest.prologue.mission);
  const catalog = storyCatalog({ manifest, levels, missions, strings, playable: (id) => BUILT.has(id) });
  const backdropMap = await json(MAPS + "harbour-4.json");

  if (q.has("fresh")) localStorage.clear();
  if (q.has("demo")) {
    const s = defaultSave();
    s.progress["harbour-4"] = { cleared: true, stars: [true, true, false], bestTimeS: 74.2, gadgets: [] };
    s.progress["c1-l1"] = { cleared: true, stars: [true, true, true], bestTimeS: 74.2, gadgets: ["lockpick"] };
    s.lastLevel = "c1-l2";
    s.checkpoint = { levelId: "c1-l2", checkpointId: "rack", tick: 4200, savedAt: "" };
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  }
  if (q.has("corrupt")) localStorage.setItem(SAVE_KEY, "{not json");

  const game = document.getElementById("game")!;
  const screen = (q.get("screen") ?? "title") as ScreenId;
  const overlay = ["pause", "briefing", "document", "debrief", "caught"].includes(screen);
  const shell = mountShell(document.body, {
    catalog,
    bindings: DEFAULT_BINDINGS,
    actions: ACTIONS.map((a) => ({ id: a.id, label: a.label })),
    version: "0.14",
    now: () => "2026-12-17T21:40:00.000Z",
    start: overlay ? null : (screen as "title"),
    backdropMap,
  });
  if (q.get("input") === "pad") document.querySelector(".gl-shell")?.setAttribute("data-input", "pad");

  const levelId = q.get("level") ?? "harbour-4";
  const story = (id: string) => storyLevel(missions[id] ? { mission: missions[id], strings } : { level: levels[id], strings });
  const playing = async (id: string) => {
    game.hidden = false;
    game.dataset.level = id;
    const map = await json(MAPS + `${id}.json`).catch(() => null);
    game.innerHTML = map ? mapStill(map, { sweep: "still", key: "game" }) : "";
    return map;
  };
  shell.on("play", (e) => void playing(e.levelId).then((map) => shell.brief({ levelId: e.levelId, story: story(e.levelId), map })));
  shell.on("continue", (e) => void playing(e.levelId));
  shell.on("quit", () => (game.hidden = true));
  shell.on("restart", (e) => e.levelId && void playing(e.levelId));
  // Stand-in for the game's own pause key while a level runs.
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !shell.isOpen && game.dataset.level) shell.pause(game.dataset.level);
  });

  if (overlay) {
    const map = await playing(levelId);
    const s = story(levelId);
    if (screen === "pause") shell.pause(levelId);
    else if (screen === "briefing") shell.brief({ levelId, story: s, map });
    else if (screen === "document") {
      const d = storyDocument({ docs, story: s, mission: missions[levelId], strings, id: q.get("doc") ?? "stub-book" });
      if (d) void shell.readDocument(d);
    } else if (screen === "debrief") {
      const style = (q.get("style") ?? "ghost") as StyleVariant;
      const all = q.get("stars") !== "2";
      shell.debrief({
        levelId,
        story: s,
        result: {
          objectives: s.objectives.map((o) => ({ id: o.id, done: !o.optional || all, optional: o.optional })),
          stars: s.stars.map((x) => ({ kind: x.kind, met: x.star === 1 || all || x.star === 2 })),
          stats: { ticks: 20 * 131, spots: style === "ghost" ? 0 : 2, kills: style === "lethal" ? 1 : 0 },
          receipt: { variant: style },
        },
        rewinds: 0,
      });
    } else if (screen === "caught") {
      shell.caught({ levelId, catcher: "Kestle", cause: (q.get("cause") ?? "seen") as CaughtCause, room: "Corridor", light: "lit", seconds: 1.5, canRewind: q.get("rewind") !== "0" });
    }
  }
  if (q.has("tab")) {
    for (let i = 0; i < Number(q.get("tab")); i++) document.querySelector(".gl-shell .layer > section")?.dispatchEvent(new CustomEvent("shell:tab", { detail: 1 }));
  }
  (window as unknown as { shell: typeof shell }).shell = shell;
  document.title = `${document.title} · ready`;
}

void main();
