import { SIM_TICKS, simulate } from "./simulate.js";
import { loadContent } from "./content-host.js";
import { loadDetection, loadProfile } from "./profile.js";
import { readFileSync } from "node:fs";
import { playHash, runScript, startPlay } from "./play.js";
import { HARBOUR4_MAP_URL, HARBOUR4_WALKTHROUGH } from "./walkthrough.js";

function intArg(argv: string[], flag: string, fallback: number): number {
  const i = argv.indexOf(flag);
  const v = i >= 0 ? Number(argv[i + 1]) : fallback;
  if (!Number.isInteger(v)) throw new Error(`${flag} needs an integer`);
  return v;
}

function profileArg(argv: string[]): string | undefined {
  const i = argv.indexOf("--profile");
  if (i < 0) return undefined;
  const v = argv[i + 1];
  if (!v) throw new Error("--profile needs a name");
  return v;
}

const seed = intArg(process.argv, "--seed", 1);
const profile = loadProfile(profileArg(process.argv));
if (!profile.ok) {
  for (const e of profile.errors) console.error(e);
  process.exit(1);
}
const content = loadContent(profile.plugins);
if (!content.ok) {
  for (const e of content.errors) console.error(e);
  process.exit(1);
}
// A profile that turns commands into actions cannot run the counter sim (its systems read components that sim never
// registers), so it plays the scripted harbour-4 walkthrough instead.
if (profile.ids.includes("base.actions")) {
  const det = loadDetection();
  const r = startPlay(profile.plugins, JSON.parse(readFileSync(HARBOUR4_MAP_URL, "utf8")), { seed, detection: det.ok ? det.config : undefined });
  if (!r.ok) {
    for (const e of r.errors) console.error(e);
    process.exit(1);
  }
  const run = runScript(r.session, HARBOUR4_WALKTHROUGH);
  const counts = new Map<string, number>();
  for (const e of r.session.events) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
  const summary = `events ${[...counts].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([t, n]) => `${t}=${n}`).join(" ")}`;
  if (!run.ok) {
    console.error(`walkthrough step ${run.step}: ${run.error}`);
    console.error(summary);
    process.exit(1);
  }
  console.log(`seed=${seed} ticks=${run.ticks} hash=${playHash(r.session)} profile=${profile.profile} script=harbour-4 plugins=${content.installed.join(",")}`);
  console.log(summary);
} else {
  console.log(`seed=${seed} ticks=${SIM_TICKS} hash=${simulate(seed, SIM_TICKS, profile.plugins)} profile=${profile.profile} plugins=${content.installed.join(",")}`);
}
