// Writes docs/EVENTS.md from the event catalog; the events test fails when the file is out of date.
import { writeFileSync } from "node:fs";
import { renderKnownEventsDoc } from "../packages/plugins/dist/index.js";

const out = new URL("../docs/EVENTS.md", import.meta.url);
writeFileSync(out, renderKnownEventsDoc());
console.log(`wrote ${out.pathname}`);
