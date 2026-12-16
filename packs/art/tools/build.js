#!/usr/bin/env node
// Validates every icon + states + tokens, then rebuilds manifest.json and tokens.css.
// Adding an asset = dropping icons/<id>.json and running this. Exit code 1 on any error.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const S = require(path.join(root, 'symbol.js'));
const read = f => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const errors = [];
const fail = (where, msgs) => msgs.forEach(m => errors.push(`${where}: ${m}`));

let tokens, states;
try { tokens = read('tokens.json'); states = read('states.json'); } catch (e) { console.error(e.message); process.exit(1); }
const hexRe = /^#[0-9a-f]{6}$/i;
for (const [k, v] of Object.entries(tokens.colors)) if (!hexRe.test(v)) fail('tokens.json', [`colour "${k}" must be #rrggbb`]);
if (!(tokens.glow.global >= 0 && tokens.glow.global <= 1)) fail('tokens.json', ['glow.global must be 0..1']);
fail('states.json', S.validateStates(states, tokens));

const entries = [], seen = new Set();
for (const file of fs.readdirSync(path.join(root, 'icons')).filter(f => f.endsWith('.json')).sort()) {
  let icon;
  try { icon = read('icons/' + file); } catch (e) { fail(file, [`invalid JSON: ${e.message}`]); continue; }
  fail(file, S.validateIcon(icon, tokens));
  if (icon.id && file !== icon.id + '.json') fail(file, [`file name must be "${icon.id}.json"`]);
  if (seen.has(icon.id)) fail(file, [`duplicate id ${icon.id}`]);
  seen.add(icon.id);
  entries.push({ id: icon.id, label: icon.label, category: icon.category, tags: icon.tags, size: icon.size, file: 'icons/' + file });
}

if (errors.length) { console.error(errors.join('\n')); console.error(`\n${errors.length} error(s), manifest not written`); process.exit(1); }

fs.writeFileSync(path.join(root, 'manifest.json'), JSON.stringify({ version: 1, icons: entries }, null, 2) + '\n');
const css = [':root {', '  /* generated from tokens.json by tools/build.js: do not edit */'];
for (const [k, v] of Object.entries(tokens.colors)) css.push(`  --c-${k.replace(/\./g, '-')}: ${v};`);
for (const [k, v] of Object.entries(tokens.lines)) css.push(`  --line-${k}: ${v};`);
css.push(`  --glow-global: ${tokens.glow.global};`);
for (const [k, v] of Object.entries(tokens.glow.levels)) css.push(`  --glow-${k}: ${v};`);
css.push('}');
fs.writeFileSync(path.join(root, 'tokens.css'), css.join('\n') + '\n');
console.log(`ok: ${entries.length} icons, ${Object.keys(states).length} states`);
