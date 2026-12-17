#!/usr/bin/env node
// Rewrites spec files in the house layout: one top-level key per line, one part per line, groups opened over
// their children. Content is unchanged (parse, then print). Usage: node tools/format-spec.mjs specs/<id>.json ...
import { readFileSync, writeFileSync } from 'node:fs';

const inline = (v) => (Array.isArray(v) ? `[${v.map(inline).join(', ')}]`
  : v && typeof v === 'object' ? (Object.keys(v).length ? `{ ${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ')} }` : '{}')
    : JSON.stringify(v));

function part(p, ind) {
  if (!p.parts) return ind + inline(p);
  const head = Object.entries(p).filter(([k]) => k !== 'parts').map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ');
  return `${ind}{ ${head}, "parts": [\n${p.parts.map((c) => part(c, ind + '  ')).join(',\n')}\n${ind}] }`;
}

export function formatSpec(d) {
  const lines = Object.entries(d).map(([k, v]) => {
    if ((k === 'parts' || k === 'sockets' || k === 'colliders') && Array.isArray(v)) {
      return `  ${JSON.stringify(k)}: [\n${v.map((p) => (k === 'parts' ? part(p, '    ') : `    ${inline(p)}`)).join(',\n')}\n  ]`;
    }
    return `  ${JSON.stringify(k)}: ${inline(v)}`;
  });
  const out = `{\n${lines.join(',\n')}\n}\n`;
  if (JSON.stringify(JSON.parse(out)) !== JSON.stringify(d)) throw new Error(`${d.id}: formatting changed the content`);
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const f of process.argv.slice(2)) writeFileSync(f, formatSpec(JSON.parse(readFileSync(f, 'utf8'))));
}
