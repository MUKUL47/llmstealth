// Story screens in headless Chromium: checks the screen flow, fails on any console error, writes shots/story-*.png.
// Usage (after `tsc -b packages/shell`): node packages/shell/tools/story-shots.mjs
// Needs playwright-core and a Chromium headless shell; set PLAYWRIGHT_CORE and CHROMIUM if they are not found.
import { createServer } from "node:http";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SHELL = resolve(fileURLToPath(new URL("..", import.meta.url)));
const ROOT = resolve(SHELL, "../../..");
const SHOTS = join(SHELL, "shots");
const types = { ".js": "text/javascript", ".json": "application/json", ".html": "text/html", ".css": "text/css" };
const server = createServer((req, res) => {
  const file = join(ROOT, decodeURIComponent((req.url ?? "/").split("?")[0]));
  if (!file.startsWith(ROOT) || !existsSync(file)) return res.writeHead(404), res.end();
  res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${server.address().port}/game/packages/shell/preview.html`;

const pw = await import(process.env.PLAYWRIGHT_CORE ?? join(homedir(), "mukul/wortweise/node_modules/playwright-core/index.mjs"));
const dir = join(homedir(), ".cache/ms-playwright");
const exe = process.env.CHROMIUM ?? readdirSync(dir).filter((d) => d.startsWith("chromium_headless_shell")).map((d) => join(dir, d, "chrome-headless-shell-linux64/chrome-headless-shell")).find(existsSync);
const browser = await pw.chromium.launch({ executablePath: exe });

const errors = [];
const failures = [];
const check = (ok, what) => (ok ? console.log(`ok   ${what}`) : (failures.push(what), console.log(`FAIL ${what}`)));

async function open(query, size = { width: 1600, height: 900 }) {
  const page = await browser.newPage({ viewport: size });
  page.on("pageerror", (e) => errors.push(`${query}: ${e}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`${query}: ${m.text()}`));
  await page.goto(`${base}?fresh&${query}`);
  await page.waitForFunction(() => document.title.endsWith("ready"), null, { timeout: 15000 });
  // Line-by-line reveals and the receipt print finish within about 4 s.
  await page.waitForTimeout(3600);
  return page;
}
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `story-${name}.png`) });
const screenOf = (page) => page.evaluate(() => window.shell.screen);
const events = (page) =>
  page.evaluate(() => {
    window.__ev = [];
    for (const ev of ["begin", "rewind", "restart", "quit", "play", "documentClosed"]) window.shell.on(ev, (e) => window.__ev.push([ev, e]));
  });

// Title: the prologue is the new contract, stars count built levels, the backdrop is the harbour-4 plan.
{
  const p = await open("screen=title");
  await shot(p, "title");
  const text = await p.locator(".gl-shell nav.menu").innerText();
  check(text.includes("New contract") && text.includes("HO-0100 · Carbon Copy"), "title offers HO-0100 Carbon Copy as the new contract");
  check(text.includes("0 of 9 stars"), "title counts stars of built levels only (9)");
  check((await p.locator(".backdrop.map .mapstill").count()) === 1, "title backdrop is the map still");
  // Flow: play -> briefing over the paused map -> any key begins.
  await events(p);
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => window.shell.screen === "briefing");
  check(true, "play opens the briefing");
  await p.waitForTimeout(500);
  await p.keyboard.press("w");
  await p.waitForTimeout(100);
  const ev = await p.evaluate(() => window.__ev);
  check(!(await p.evaluate(() => window.shell.isOpen)) && ev.filter((e) => e[0] === "begin").length === 1, "any key on the briefing emits begin once and closes it");
  await p.close();
}

for (const [lv, size] of [["harbour-4", { width: 1600, height: 900 }], ["c1-l2", { width: 1600, height: 900 }], ["c1-l1", { width: 1280, height: 720 }]]) {
  const p = await open(`screen=briefing&level=${lv}`, size);
  await shot(p, `briefing-${lv}`);
  check((await p.locator(".exit-n").count()) >= 1, `briefing ${lv} numbers the exits`);
  await p.close();
}

for (const doc of ["stub-book", "read-backup-log", "note-phone"]) {
  const p = await open(`screen=document&level=harbour-4&doc=${doc}`);
  await shot(p, `doc-${doc}`);
  check((await p.locator("mark.hl").count()) >= 1, `document ${doc} highlights the clue`);
  if (doc === "read-backup-log") {
    await events(p);
    await p.keyboard.press("Space");
    await p.waitForTimeout(150);
    const toast = (await p.locator(".gl-float .toast").textContent().catch(() => "")) ?? "";
    check(toast.includes("Intel added · HO-0100"), "closing the backup log shows Intel added");
    check((await screenOf(p)) === null, "any key closes the document");
    await p.waitForTimeout(400);
    await shot(p, "doc-intel-toast");
  }
  await p.close();
}

for (const [name, q, size] of [
  ["debrief-h4", "level=harbour-4&style=ghost", { width: 1600, height: 900 }],
  ["debrief-h4-lethal", "level=harbour-4&style=lethal&stars=2", { width: 1600, height: 900 }],
  ["debrief-c1-l1", "level=c1-l1&style=nonLethal", { width: 1280, height: 720 }],
]) {
  const p = await open(`screen=debrief&${q}`, size);
  await shot(p, name);
  if (name === "debrief-h4") {
    const r = await p.locator(".rcpt").innerText();
    check(r.includes("3,000.00") && r.includes("4,800.00") && r.includes("THE GAP HAS NO LINE"), "receipt keeps 4,800 received / 3,000 paid");
    const box = await p.locator(".rcpt").boundingBox();
    check(box && box.y + box.height <= 900, "receipt fits a 900 px viewport");
    check((await p.getByRole("button", { name: /Next contract.*HO-0101/ }).count()) === 1, "debrief offers the next contract");
    await p.getByRole("button", { name: /Level select/ }).click();
    check((await screenOf(p)) === "levels", "debrief Level select opens level select");
  }
  await p.close();
}

{
  const p = await open("screen=caught&level=harbour-4");
  await shot(p, "caught");
  check((await p.locator(".caught-line").innerText()).startsWith("Kestle saw you in the lit corridor"), "caught card says who and how");
  await events(p);
  await p.keyboard.press("Backspace");
  check((await p.evaluate(() => window.__ev.map((e) => e[0]))).includes("rewind"), "Backspace on the caught card rewinds");
  await p.close();
  const q = await open("screen=caught&level=harbour-4&rewind=0&cause=heard");
  await shot(q, "caught-norewind");
  check((await q.getByRole("button", { name: /Rewind/ }).count()) === 0, "no Rewind button when the run has none");
  await q.keyboard.press("l");
  check((await screenOf(q)) === "levels", "L on the caught card opens level select");
  await q.close();
}

// The prototype's receipt (F32) at 1600x900.
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on("pageerror", (e) => errors.push(`prototype: ${e}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`prototype: ${m.text()}`));
  await page.goto(`http://127.0.0.1:${server.address().port}/packs/ui/story/index.html#8`);
  await page.waitForTimeout(2500);
  const box = await page.locator(".rcpt").boundingBox();
  const stage = await page.locator(".stage").boundingBox();
  check(box && stage && box.y + box.height <= stage.y + stage.height + 1, "prototype receipt fits inside the stage at 1600x900");
  await page.screenshot({ path: join(SHOTS, "story-prototype-receipt.png") });
  await page.close();
}

await browser.close();
server.close();
for (const e of errors) console.log(`console error: ${e}`);
console.log(`${failures.length} failed, ${errors.length} console errors`);
process.exit(failures.length || errors.length ? 1 : 0);
