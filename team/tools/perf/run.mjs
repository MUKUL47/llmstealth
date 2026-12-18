import { chromium } from "/home/mukul/mukul/wortweise/node_modules/playwright-core/index.mjs";
const MODE = process.argv[2] ?? "gpu";
const EXTRA = process.argv[3] ?? "";
const W = Number(process.argv[4] ?? 1600), H = Number(process.argv[5] ?? 900), DSF = Number(process.argv[6] ?? 1);
const args = MODE === "gpu" ? ["--headless=new", "--use-angle=gl", "--ignore-gpu-blocklist"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const browser = await chromium.launch({ executablePath: "/home/mukul/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome", args, ignoreDefaultArgs: MODE === "gpu" ? ["--headless"] : [] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF })).newPage();
  page.on("pageerror", (e) => console.log("PAGEERROR", String(e)));
  page.on("console", (m) => { if (m.type() === "error") console.log("console:", m.text().slice(0, 200)); });
  await page.goto("http://127.0.0.1:8891/demo.html?view=iso&level=c1-l3&seed=7&perf" + EXTRA, { waitUntil: "load" });
  await page.waitForFunction(() => window.__demo && window.__isoSet && window.__isoAnim && window.__isoStealth && window.__isoPerf, null, { timeout: 180000, polling: 500 });
  for (let i = 0; i < 6; i++) { if (!(await page.evaluate(() => window.__demo.shell.isOpen))) break; await page.keyboard.press("Enter"); await sleep(1500); }
  await sleep(MODE === "gpu" ? 6000 : 15000);
  const r = await page.evaluate(() => window.__isoPerf.report());
  console.log(JSON.stringify(r));
  if (process.argv[7]) await page.screenshot({ path: process.argv[7] });
} finally { await browser.close(); }
