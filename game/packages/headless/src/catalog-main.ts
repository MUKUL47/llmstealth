import { formatCatalog } from "./catalog.js";
import { loadContent } from "./content-host.js";
import { loadProfile } from "./profile.js";

const i = process.argv.indexOf("--profile");
const profile = loadProfile(i >= 0 ? process.argv[i + 1] : undefined);
const r = profile.ok ? loadContent(profile.plugins) : profile;
if (!r.ok) {
  for (const e of r.errors) console.error(e);
  process.exit(1);
}
console.log(formatCatalog(r.registry));
