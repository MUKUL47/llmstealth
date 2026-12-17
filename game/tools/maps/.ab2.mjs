import { readFileSync } from "node:fs";
import { startPlay } from "../../packages/headless/dist/play.js";
import { DEMO_POCKET, DEMO_ASSET_EXTRAS, demoHostData } from "../../packages/headless/dist/demo.js";
import { loadDemoData } from "../../packages/headless/dist/profile.js";
import { profileFromJson } from "../../packages/plugins/dist/index.js";
import { runBot } from "../../packages/bots/dist/run.js";
import { STYLES } from "../../packages/bots/dist/style.js";
const raw = JSON.parse(readFileSync("maps/c1-l2.json", "utf8"));
const data = loadDemoData().data;
for (const variant of ["none", "pocket", "extras", "both"]) {
  let wins = 0;
  for (let i = 0; i < 12; i++) {
    const prof = profileFromJson(data.pluginsJson, "play", demoHostData(data));
    const r = startPlay(prof.plugins, raw, { seed: 1 + i, detection: data.detection, difficulty: "normal",
      ...(variant === "pocket" || variant === "both" ? { pocket: DEMO_POCKET } : {}),
      ...(variant === "extras" || variant === "both" ? { assetExtras: DEMO_ASSET_EXTRAS } : {}), stimuli: data.distractions.engine.stimuli });
    const res = runBot(r.session, { map: "c1-l2", style: STYLES.reckless, seed: 1 + i, size: raw.size, objective: "access-log", maxTicks: 8000 });
    if (res.outcome === "win") wins++;
  }
  console.log(variant, wins);
}
