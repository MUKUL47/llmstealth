// Renders a map to PNG through the real Canvas 2D renderer in headless Chromium, for reviewing level shapes.
// Usage (after `tsc -b`): node packages/render-canvas2d/tools/shot.mjs <map id> [ticks] [out.png] [centre x] [centre y] [px per tile]
// PLAYER_VIEW=1 hides characters the player cannot see (client PlayerView); PEEK=<door entity id> peeks through it.
// Needs playwright-core and a Chromium headless shell; set PLAYWRIGHT_CORE and CHROMIUM if they are not found.
import { createServer } from "node:http";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const GAME = resolve(fileURLToPath(new URL("../../..", import.meta.url)));
const ROOT = resolve(GAME, "..");
const [id = "shapes-demo", ticksArg = "120", outArg, camX, camY, pxPerTile] = process.argv.slice(2);
const out = resolve(outArg ?? join(GAME, "tools/maps/shots", `${id}.png`));

const dist = (pkg, file = "index.js") => pathToFileURL(join(GAME, "packages", pkg, "dist", file)).href;
const { startPlay } = await import(dist("headless", "play.js"));
const { loadDetection, loadProfile } = await import(dist("headless", "profile.js"));
const { entityView, viewInfoOf, detectView, LightFieldCache, PlayerView, applyPlayerView, isCharacter } = await import(dist("client"));

const raw = JSON.parse(readFileSync(join(GAME, "maps", `${id}.json`), "utf8"));
const profile = loadProfile("play");
const detection = loadDetection();
if (!profile.ok || !detection.ok) throw new Error("profile or detection failed to load");
const r = startPlay(profile.plugins, raw, { seed: 1, detection: detection.config, difficulty: "normal" });
if (!r.ok) throw new Error(r.errors.join("\n"));
const s = r.session;
for (let i = 0; i < Number(ticksArg); i++) s.sched.step();

const iconIds = new Set(readdirSync(join(ROOT, "packs/art/icons")).map((f) => JSON.parse(readFileSync(join(ROOT, "packs/art/icons", f), "utf8")).id));
const entities = [];
for (const e of s.world.query(s.world.componentType("transform"))) {
  const asset = s.assetOf(e);
  const v = entityView(s.world, e, viewInfoOf(asset ? s.registry.get(asset) : undefined, (x) => iconIds.has(x)));
  if (v) entities.push(v);
}
const detect = detectView(s.world, detection.config, s.map, { floor: 0, player: s.player, lightField: new LightFieldCache() });
let shown = { entities, detect };
let extra = {};
if (process.env.PLAYER_VIEW) {
  const pv = new PlayerView();
  const door = process.env.PEEK ? s.byName(process.env.PEEK) : undefined;
  const peek = door !== undefined ? [{ door, side: Number(process.env.PEEK_SIDE ?? 1), age: 1, seconds: 2 }] : [];
  const vis = pv.update(s.world, s.player, peek);
  shown = applyPlayerView(entities, detect, vis, (id) => isCharacter(s.world, id, s.player));
  if (peek.length) extra = { peek };
}
const view = { tick: s.world.tick, map: s.map, floor: 0, entities: shown.entities, ...extra, detect: { ...shown.detect, lightField: { ...detect.lightField, values: [...detect.lightField.values] } } };

const pkgs = readdirSync(join(GAME, "packages")).filter((p) => existsSync(join(GAME, "packages", p, "dist/index.js")));
const importMap = { imports: Object.fromEntries(pkgs.map((p) => [`@llmstealth/${p}`, `/game/packages/${p}/dist/index.js`])) };
const page = `<!doctype html><html><body style="margin:0;background:#000">
<canvas id="c"></canvas>
<script type="importmap">${JSON.stringify(importMap)}</script>
<script type="module">
import { artPackFrom, drawFrame, GeometryCache, fitZoom } from "@llmstealth/render-canvas2d";
const j = (p) => fetch(p).then((r) => r.json());
const icons = await j("/icons.json");
const mod = { exports: {} };
new Function("module", "exports", await (await fetch("/packs/art/symbol.js")).text())(mod, mod.exports);
const res = artPackFrom({ id: "packs/art", tokens: await j("/packs/art/tokens.json"), states: await j("/packs/art/states.json"), manifest: await j("/packs/art/manifest.json"), icons, drawer: mod.exports });
if (!res.ok) throw new Error(res.errors.join("\\n"));
const view = await j("/view.json");
view.detect.lightField.values = Float32Array.from(view.detect.lightField.values);
const vp = { w: innerWidth, h: innerHeight, dpr: 1 };
const c = document.getElementById("c");
c.width = vp.w; c.height = vp.h;
const make = (w, h) => { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const ctx = cv.getContext("2d"); return ctx ? { canvas: cv, ctx } : undefined; };
const cam = ${JSON.stringify({ x: camX === undefined ? undefined : Number(camX), y: camY === undefined ? undefined : Number(camY), zoom: pxPerTile === undefined ? undefined : Number(pxPerTile) })};
const camera = { x: cam.x ?? view.map.size.w / 2, y: cam.y ?? view.map.size.h / 2, zoom: cam.zoom ?? fitZoom(view.map.size, vp, 8) };
drawFrame(c.getContext("2d"), res.pack, { view, camera, alpha: 0, time: 1 }, vp, new GeometryCache(make));
document.title = "done";
</script></body></html>`;

const types = { ".js": "text/javascript", ".json": "application/json", ".html": "text/html" };
const iconsJson = JSON.stringify(readdirSync(join(ROOT, "packs/art/icons")).map((f) => JSON.parse(readFileSync(join(ROOT, "packs/art/icons", f), "utf8"))));
const server = createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
  const send = (body, type) => (res.writeHead(200, { "content-type": type }), res.end(body));
  if (url === "/") return send(page, types[".html"]);
  if (url === "/view.json") return send(JSON.stringify(view), types[".json"]);
  if (url === "/icons.json") return send(iconsJson, types[".json"]);
  const file = join(ROOT, url);
  if (!file.startsWith(ROOT) || !existsSync(file)) return res.writeHead(404), res.end();
  send(readFileSync(file), types[extname(file)] ?? "application/octet-stream");
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const port = server.address().port;

const pw = await import(process.env.PLAYWRIGHT_CORE ?? join(homedir(), "mukul/wortweise/node_modules/playwright-core/index.mjs"));
const shellDir = join(homedir(), ".cache/ms-playwright");
const shell = process.env.CHROMIUM ?? readdirSync(shellDir).filter((d) => d.startsWith("chromium_headless_shell")).map((d) => join(shellDir, d, "chrome-linux/headless_shell")).find(existsSync)
  ?? readdirSync(shellDir).filter((d) => d.startsWith("chromium_headless_shell")).map((d) => join(shellDir, d, "chrome-headless-shell-linux64/chrome-headless-shell")).find(existsSync);
const browser = await pw.chromium.launch({ executablePath: shell });
const tab = await browser.newPage({ viewport: { width: raw.size.w * 52 + 16, height: raw.size.h * 52 + 16 } });
const errors = [];
tab.on("pageerror", (e) => errors.push(String(e)));
tab.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await tab.goto(`http://127.0.0.1:${port}/`);
await tab.waitForFunction(() => document.title === "done", null, { timeout: 15000 }).catch(() => {});
await tab.screenshot({ path: out });
await browser.close();
server.close();
if (errors.length) console.error(errors.join("\n"));
console.log(out);
