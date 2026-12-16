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
const sc = tokens.scale || {};
if (!sc.wall || sc.wall.thickness !== tokens.lines.wall) fail('tokens.json', ['scale.wall.thickness must equal lines.wall']);
if (!sc.player || !sc.npc) fail('tokens.json', ['scale.player and scale.npc are required']);
else for (const k of ['player', 'npc']) if (Math.abs(sc[k].markerRadius + tokens.lines.char / 2 - sc[k].collisionRadius) > 0.005) fail('tokens.json', [`scale.${k}.markerRadius + char line/2 must equal collisionRadius`]);

fail('tokens.json', checkLook(tokens));
fail('tokens.json', checkPresets(tokens));

const entries = [], seen = new Set();
for (const file of fs.readdirSync(path.join(root, 'icons')).filter(f => f.endsWith('.json')).sort()) {
  let icon;
  try { icon = read('icons/' + file); } catch (e) { fail(file, [`invalid JSON: ${e.message}`]); continue; }
  fail(file, S.validateIcon(icon, tokens));
  fail(file, checkMaterial(icon, tokens));
  if (icon.id && file !== icon.id + '.json') fail(file, [`file name must be "${icon.id}.json"`]);
  if (seen.has(icon.id)) fail(file, [`duplicate id ${icon.id}`]);
  seen.add(icon.id);
  entries.push(Object.assign({ id: icon.id, label: icon.label, category: icon.category, tags: icon.tags, size: icon.size }, icon.material ? { material: icon.material } : {}, icon.body ? { body: icon.body } : {},
    icon.variants ? { variants: 1 + icon.variants.length } : {}, { file: 'icons/' + file }));
}

for (const k of ['icon', 'lockedIcon']) if (tokens.structure && !seen.has(tokens.structure.door[k])) fail('tokens.json', [`structure.door.${k} "${tokens.structure.door[k]}" is not an icon`]);

if (errors.length) { console.error(errors.join('\n')); console.error(`\n${errors.length} error(s), manifest not written`); process.exit(1); }

fs.writeFileSync(path.join(root, 'manifest.json'), JSON.stringify({ version: 1, icons: entries }, null, 2) + '\n');
const css = [':root {', '  /* generated from tokens.json by tools/build.js: do not edit */'];
for (const [k, v] of Object.entries(tokens.colors)) css.push(`  --c-${k.replace(/\./g, '-')}: ${v};`);
for (const [k, v] of Object.entries(tokens.lines)) css.push(`  --line-${k}: ${v};`);
// every numeric token becomes a CSS var; colour references and string lists stay JSON-only
const flat = (o, p) => Object.entries(o).forEach(([k, v]) => {
  if (v && typeof v === 'object' && !Array.isArray(v)) return flat(v, p + k + '-');
  if (typeof v === 'number' || (Array.isArray(v) && v.every(n => typeof n === 'number'))) css.push(`  --${p}${k}: ${Array.isArray(v) ? v.join(' ') : v};`);
});
css.push(`  --glow-global: ${tokens.glow.global};`);
for (const [k, v] of Object.entries(tokens.glow.levels)) css.push(`  --glow-${k}: ${v};`);
for (const sec of ['scale', 'light', 'cone', 'structure', 'floors', 'emissive', 'label', 'hud', 'noise', 'density', 'detect']) if (tokens[sec]) flat(tokens[sec], sec + '-');
css.push('}');
fs.writeFileSync(path.join(root, 'tokens.css'), css.join('\n') + '\n');
console.log(`ok: tokens v${tokens.version}, ${entries.length} icons, ${Object.keys(states).length} states`);

// Look tokens the C04 renderer reads: every colour/line/flicker/icon reference must resolve, numbers must be in range.
function checkLook(t) {
  const e = [], L = t.light || {}, col = (where, v) => { if (!(v in t.colors)) e.push(`${where}: colour "${v}" not in colors`); };
  const in01 = (where, v) => { if (!(typeof v === 'number' && v >= 0 && v <= 1)) e.push(`${where} must be 0..1`); };
  const rgb = (where, v) => { if (!(Array.isArray(v) && v.length === 3 && v.every(n => Number.isInteger(n) && n >= 0 && n <= 255))) e.push(`${where} must be [r,g,b] 0..255`); };
  rgb('light.ambient', L.ambient); rgb('light.maskTint', L.maskTint); rgb('light.desatTo', L.desatTo);
  for (const k of ['wash', 'desat', 'pool', 'cone']) in01('light.' + k, L[k]);
  if (!(L.bands && L.bands.dark > 0 && L.bands.dark < L.bands.lit && L.bands.lit < 1)) e.push('light.bands needs 0 < dark < lit < 1');
  if (!(Number.isInteger(L.lightmapPxPerTile) && L.lightmapPxPerTile >= 4)) e.push('light.lightmapPxPerTile must be an integer >= 4');
  const fo = L.falloff || [];
  if (!(fo.length >= 2 && fo[0][0] === 0 && fo[fo.length - 1][0] === 1 && fo[fo.length - 1][1] === 0 && fo.every((s, i) => !i || (s[0] > fo[i - 1][0] && s[1] <= fo[i - 1][1]))))
    e.push('light.falloff must run from [0,x] to [1,0], positions rising, values falling');
  for (const [k, m] of Object.entries(L.mood || {})) { col(`light.mood.${k}`, m.color); if (m.flicker && !(m.flicker in (L.flicker || {}))) e.push(`light.mood.${k}: unknown flicker "${m.flicker}"`); }
  const S = t.structure || {}, sc = t.scale || {};
  if (!S.edge || !S.block || !S.door) e.push('structure.edge, .block and .door are required');
  else {
    col('structure.edge.fill', S.edge.fill); col('structure.edge.core', S.edge.core); col('structure.block.fill', S.block.fill); col('structure.block.rim', S.block.rim);
    if (!(S.door.leafLine in t.lines)) e.push('structure.door.leafLine not in lines');
    e.push(...checkWallBand(t));
  }
  const DH = L.darkHatch;
  if (!DH) e.push('light.darkHatch is required (alpha 0 turns it off)');
  else { col('light.darkHatch.color', DH.color); in01('light.darkHatch.alpha', DH.alpha); if (!(DH.line in t.lines)) e.push('light.darkHatch.line not in lines');
    if (!(DH.spacing > 0 && Number.isInteger(DH.pxPerTile * DH.spacing))) e.push('light.darkHatch: pxPerTile x spacing must be a whole number of pixels so the pattern tiles seamlessly'); }
  if (sc.wall && sc.wall.mode !== 'edge') e.push('scale.wall.mode must be "edge" (walls sit on grid lines)');
  if (sc.wall && Math.abs(sc.wall.endExtend - sc.wall.thickness / 2) > 1e-9) e.push('scale.wall.endExtend must be half the thickness so corners close');
  if (sc.wall && sc.wall.units !== sc.wall.thickness * 256) e.push('scale.wall.units must be thickness x 256 (engine units)');
  if (sc.door && sc.wall && sc.door.thickness !== sc.wall.thickness) e.push('scale.door.thickness must equal scale.wall.thickness');
  const F = t.floors || {};
  for (const [room, kind] of Object.entries(F.byRoom || {})) if (!F[kind]) e.push(`floors.byRoom.${room}: unknown floor "${kind}"`);
  for (const c of Object.keys(t.colors)) if (c.startsWith('room.') && !(F.byRoom || {})[c.slice(5)]) e.push(`floors.byRoom has no entry for ${c}`);
  for (const [k, f] of Object.entries(F)) if (f && typeof f === 'object' && !Array.isArray(f) && k !== 'byRoom') for (const [n, v] of Object.entries(f)) if (/Alpha$/.test(n)) [].concat(v).forEach(a => in01(`floors.${k}.${n}`, a));
  const E = t.emissive || {}; col('emissive.ledOn', E.ledOn); col('emissive.ledOff', E.ledOff); if (E.exitSign) col('emissive.exitSign', E.exitSign.color);
  if (t.label) col('label.color', t.label.color);
  const H = (t.hud || {}).lightMeter; if (H) for (const k of ['on', 'off', 'text', 'textHidden', 'panel']) col('hud.lightMeter.' + k, H[k]);
  const N = (t.noise || {}).ring; if (N) { col('noise.ring.color', N.color); if (!(N.line in t.lines)) e.push('noise.ring.line not in lines'); }
  const need = ['floor.texture', 'props.under', 'light.multiply', 'emissive', 'edges', 'doors', 'props.over', 'cones', 'characters'];
  const ord = (t.draw || {}).order || [], at = need.map(k => ord.indexOf(k));
  if (at.includes(-1)) e.push(`draw.order must include ${need.join(', ')}`);
  else if (at.some((v, i) => i && v < at[i - 1])) e.push('draw.order: lighting must come after floors and low props, and before walls, interactives, cones and characters');
  e.push(...checkMaterials(t), ...checkDetect(t, col), ...checkCone(t));
  const D = t.density;
  if (!(D && D.roomSide[0] < D.roomSide[1] && D.corridorWidth >= (sc.corridorMin || 1))) e.push('density needs roomSide [min,max] and corridorWidth >= scale.corridorMin');
  return e;
}

// Walls are one solid band: an opaque light core over a slightly darker edge, the core keeping most of the thickness
// (a wide inset or a see-through core reads as two thin lines with a gap: the hollow-pipe look the owner rejected).
function checkWallBand(t) {
  const e = [], E = t.structure.edge, B = t.structure.block, W = t.structure.window, th = t.scale.wall.thickness;
  const lum = k => { const h = t.colors[k]; if (!h) return NaN; const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  if (!(E.coreInset >= 0 && E.coreInset <= th / 5)) e.push(`structure.edge.coreInset must be 0..${th / 5} (thickness / 5): the core is the wall, the edge only a rim`);
  if (!(E.bleed >= 0 && E.bleed <= 0.02)) e.push('structure.edge.bleed must be 0..0.02 (anti-alias seam cover only)');
  if (!(lum(E.core) > lum(E.fill))) e.push('structure.edge: core must be lighter than fill (a light band with a darker edge)');
  if (!(B.rimWidth > 0 && B.rimWidth <= th / 2)) e.push('structure.block.rimWidth must be > 0 and at most half the wall thickness');
  if (!W) e.push('structure.window is required');
  else { for (const k of ['fill', 'line']) if (!(W[k] in t.colors)) e.push(`structure.window.${k}: colour "${W[k]}" not in colors`); if (!(W.lineWidth in t.lines)) e.push('structure.window.lineWidth not in lines'); }
  return e;
}
// look.presets: the top-level groups are the default look; every other preset is a patch over them and must pass the same checks.
function checkPresets(t) {
  const e = [], Lk = t.look;
  if (!Lk || typeof Lk.presets !== 'object') return ['look.presets is required'];
  if (!(Lk.preset in Lk.presets)) e.push(`look.preset "${Lk.preset}" is not in look.presets`);
  const merge = (a, b) => { for (const [k, v] of Object.entries(b)) a[k] = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' ? merge(a[k], v) : v; return a; };
  const known = (a, b, p) => { for (const [k, v] of Object.entries(b)) { if (!(k in a)) e.push(`look.presets: ${p}${k} patches a token that does not exist`); else if (v && typeof v === 'object' && !Array.isArray(v)) known(a[k], v, p + k + '.'); } };
  for (const [name, patch] of Object.entries(Lk.presets)) {
    if ('look' in patch || 'version' in patch) e.push(`look.presets.${name} must not patch look or version`);
    known(t, patch, name + ': ');
    const m = merge(JSON.parse(JSON.stringify(t)), patch);
    e.push(...checkLook(m).map(x => `look.presets.${name}: ${x}`));
  }
  return e;
}

// Props (and solid devices) need a material, and must actually draw with one of its colours, so no prop falls back to grey.
function isMat(t, k) { const m = (t.materials || {})[k]; return !!m && typeof m === 'object' && !Array.isArray(m); }
function checkMaterial(icon, t) {
  const needs = icon.category === 'prop' || (icon.category === 'device' && icon.body && icon.body.solid);
  if (!needs) return icon.material && !isMat(t, icon.material) ? [`material "${icon.material}" not in tokens.materials`] : [];
  if (!isMat(t, icon.material)) return [`${icon.category} needs "material", one of ${Object.keys(t.materials || {}).filter(k => isMat(t, k)).join(', ')}`];
  const m = t.materials[icon.material];
  // a variant may use any shade of the same material, never another material's body colours
  const own = [m, ...Object.values(m.shades || {})].flatMap(s => [s.fill, s.edge, s.detail]);
  const uses = prims => (prims || []).some(p => own.includes(p.fill) || own.includes(p.stroke));
  const e = uses(icon.prims) ? [] : [`no prim uses a colour of material "${icon.material}"`];
  (icon.variants || []).forEach((v, i) => { if (!uses(v.prims)) e.push(`variants[${i}]: no prim uses a colour of material "${icon.material}" or its shades`); });
  return e;
}

// Material colours stay muted, and quieter still next to a hue that carries meaning (player, guard, cones, interactables).
function checkMaterials(t) {
  const e = [], M = t.materials || {}, hsl = hex => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
    let h = 0; if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0];
  };
  for (const r of M.reserved || []) if (!(r in t.colors)) e.push(`materials.reserved: "${r}" not in colors`);
  for (const [name, base] of Object.entries(M)) {
    if (!isMat(t, name)) continue;
    for (const [where, m] of [[name, base], ...Object.entries(base.shades || {}).map(([s, v]) => [`${name}.shades.${s}`, v])]) for (const k of ['fill', 'edge', 'detail']) {
      const c = m[k]; if (!(c in t.colors)) { e.push(`materials.${where}.${k}: colour "${c}" not in colors`); continue; }
      if (!c.startsWith('mat.')) continue;
      const [h, s] = hsl(t.colors[c]);
      if (s > M.maxSat) e.push(`${c}: saturation ${s.toFixed(2)} > materials.maxSat ${M.maxSat}`);
      for (const r of M.reserved || []) {
        const [rh, rs] = hsl(t.colors[r] || '#000000'), dh = Math.min(Math.abs(h - rh), 360 - Math.abs(h - rh));
        if (dh < M.nearHueDeg && s > rs * M.nearSatRatio) e.push(`${c} competes with ${r} (hue ${dh.toFixed(0)} deg apart, saturation ${s.toFixed(2)})`);
      }
    }
  }
  return e;
}

function checkDetect(t, col) {
  const e = [], D = t.detect; if (!D) return ['detect is required (detection arc look)'];
  // stage ids must match content/design/detection.json (unaware has no look)
  for (const id of ['curious', 'suspicious', 'alerting', 'spotted']) {
    const s = (D.stages || {})[id]; if (!s) { e.push(`detect.stages.${id} is required`); continue; }
    col(`detect.stages.${id}.color`, s.color); if (s.colorTo) col(`detect.stages.${id}.colorTo`, s.colorTo);
    if (!['?', '!'].includes(s.glyph)) e.push(`detect.stages.${id}.glyph must be ? or !`);
  }
  for (const [k, c] of Object.entries(D.track || {})) col(`detect.track.${k}`, c);
  col('detect.spotted.color', D.spotted.color); col('detect.spotted.panel', D.spotted.panel); col('detect.offscreen.panel', D.offscreen.panel);
  if (!(D.arc.glow in t.glow.levels)) e.push('detect.arc.glow not in glow.levels');
  if (!(D.glyph.outline in t.lines)) e.push('detect.glyph.outline not in lines');
  return e;
}

// Cones fade to zero on every side (owner 2026-12-16): rise over fadeIn, hold, fall from fadeStart to 0 at range; angular fade over edgeSoftDeg.
function checkCone(t) {
  const C = t.cone; if (!C) return ['cone is required (soft vision cone look)'];
  const e = [];
  if (!(C.fadeIn > 0 && C.fadeIn < C.fadeStart && C.fadeStart < 1)) e.push('cone needs 0 < fadeIn < fadeStart < 1 (no hard start, no hard end)');
  if (!(C.edgeSoftDeg > 0 && C.edgeSoftDeg <= 45)) e.push('cone.edgeSoftDeg must be > 0 and at most 45');
  if (!(C.lowShadow >= 0 && C.lowShadow <= 1)) e.push('cone.lowShadow must be 0..1');
  if (!(Number.isInteger(C.stops) && C.stops >= 4)) e.push('cone.stops must be an integer >= 4');
  if (!(Number.isInteger(C.pxPerTile) && C.pxPerTile >= 8 && C.blurPx >= 0)) e.push('cone.pxPerTile must be an integer >= 8 and blurPx >= 0');
  return e;
}
