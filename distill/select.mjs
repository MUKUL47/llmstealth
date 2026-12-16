// Picks a trigger-balanced, deduplicated, shuffled 2,500-line set from the bot's raw log: the first 2,000 are
// labelled by Haiku, the rest are spare.
import fs from 'node:fs';
const QUOTA = { body_found: 369, disguise_suspected: 320, guard_missing: 560, door_open: 600, power_out: 651 };
let a = 7; const rnd = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const shuffle = x => { for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
const seen = new Set(), by = {};
for (const l of fs.readFileSync(new URL('raw.jsonl', import.meta.url), 'utf8').trim().split('\n')) {
  const r = JSON.parse(l); if (seen.has(r.text)) continue; seen.add(r.text); (by[r.sit.trigger] ??= []).push(r);
}
const out = shuffle(Object.entries(QUOTA).flatMap(([k, q]) => shuffle(by[k]).slice(0, q))).map((r, i) => ({ ...r, i }));
fs.writeFileSync(new URL('data.jsonl', import.meta.url), out.map(r => JSON.stringify(r)).join('\n') + '\n');
console.log('unique per trigger', Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.length])), 'selected', out.length);
