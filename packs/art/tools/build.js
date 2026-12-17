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
for (const sec of ['scale', 'light', 'interactive', 'cone', 'structure', 'floors', 'emissive', 'label', 'hud', 'noise', 'density', 'detect', 'motion', 'fx', 'camera', 'shadow']) if (tokens[sec]) flat(tokens[sec], sec + '-');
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
  e.push(...checkDark(L, t, col, in01));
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
  e.push(...checkMaterials(t), ...checkDetect(t, col), ...checkCone(t), ...checkInteractive(t, col, in01), ...checkPolish(t, col, in01), ...checkShadow(t, col));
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

// Closed/unlit areas (owner 2026-12-16: no diagonal hatch by default). light.dark.style picks one of styles; each style is
// cut out by the gameplay DARK map, so it only ever marks floor where light < bands.dark.
function checkDark(L, t, col, in01) {
  const e = [], D = L.dark;
  if (!D || !D.styles) return ['light.dark with style and styles is required (style "none" turns it off)'];
  if (!(D.style in D.styles)) e.push(`light.dark.style "${D.style}" is not in light.dark.styles`);
  for (const [n, s] of Object.entries(D.styles)) {
    const w = 'light.dark.styles.' + n;
    if (n === 'none') continue;
    if (!['floor', 'props'].includes(s.layer)) e.push(`${w}.layer must be "floor" (under props) or "props" (over the low props)`);
    col(w + '.color', s.color); in01(w + '.alpha', s.alpha);
    if (!(s.softPx >= 0 && s.softPx <= 16)) e.push(`${w}.softPx must be 0..16 (lightmap pixels of edge falloff)`);
    if (s.desat !== undefined) in01(w + '.desat', s.desat);
    if (s.dot) { col(w + '.dot', s.dot); in01(w + '.dotAlpha', s.dotAlpha); }
    if (s.line && !(s.line in t.lines)) e.push(`${w}.line not in lines`);
    if (s.spacing !== undefined && !(s.spacing > 0 && Number.isInteger(s.pxPerTile * s.spacing))) e.push(`${w}: pxPerTile x spacing must be a whole number of pixels so the pattern tiles seamlessly`);
  }
  return e;
}

// Contact shadows (owner 2026-12-17) are polish only: soft, non-directional, and always weaker than the DARK marking, so
// no one reads a prop's foot or a wall base as a hiding spot. Lamp shadows must come from gameplay light (see STYLE.md).
function checkShadow(t, col) {
  const S = (t.shadow || {}).contact; if (!S) return ['shadow.contact is required (contact shadow look)'];
  const e = [], B = S.byHeight || {}, a = k => (B[k] || {}).alpha;
  col('shadow.contact.color', S.color);
  if ('offset' in S || 'angle' in S) e.push('shadow.contact must not have offset or angle: contact shadows are not directional');
  if (!(Number.isInteger(S.pxPerTile) && S.pxPerTile >= 8 && S.pxPerTile <= 64)) e.push('shadow.contact.pxPerTile must be an integer 8..64');
  if (!(S.maxAlpha > 0 && S.maxAlpha <= 0.35)) e.push('shadow.contact.maxAlpha must be 0..0.35 (polish, not darkness)');
  for (const k of ['flat', 'low', 'tall']) {
    const h = B[k]; if (!h) { e.push(`shadow.contact.byHeight.${k} is required`); continue; }
    if (!(h.alpha >= 0 && h.alpha <= S.maxAlpha)) e.push(`shadow.contact.byHeight.${k}.alpha must be 0..maxAlpha`);
    if (!(h.spread >= 0 && h.spread <= 0.15)) e.push(`shadow.contact.byHeight.${k}.spread must be 0..0.15 tile`);
    if (!(h.blur >= 0 && h.blur <= 0.25)) e.push(`shadow.contact.byHeight.${k}.blur must be 0..0.25 tile`);
    if (!(k in (S.heightTag || {}))) e.push(`shadow.contact.heightTag.${k} is required`);
  }
  // the collision box sits scale.prop.inset inside the drawn icon, so a smaller spread hides the shadow under the prop
  for (const k of ['low', 'tall']) if (B[k] && !(B[k].spread > t.scale.prop.inset)) e.push(`shadow.contact.byHeight.${k}.spread must exceed scale.prop.inset ${t.scale.prop.inset}`);
  if (a('flat') !== 0) e.push('shadow.contact.byHeight.flat.alpha must be 0: floor items lie on the floor');
  if (!(a('low') > 0 && a('low') <= a('tall'))) e.push('shadow.contact: low alpha must be > 0 and at most tall');
  const W = S.wallFoot || {};
  if (!(W.alpha >= 0 && W.alpha <= S.maxAlpha)) e.push('shadow.contact.wallFoot.alpha must be 0..maxAlpha');
  if (!(W.width >= 0 && W.width <= 2 * t.scale.wall.thickness)) e.push('shadow.contact.wallFoot.width must be 0..2 x wall thickness');
  if (!(W.blur >= 0 && W.blur <= 0.25)) e.push('shadow.contact.wallFoot.blur must be 0..0.25 tile');
  if (W.doorGaps !== 'excluded') e.push('shadow.contact.wallFoot.doorGaps must be "excluded" (a gap is open floor)');
  const Ch = S.character || {};
  if (!(Ch.alpha >= 0 && Ch.alpha <= S.maxAlpha)) e.push('shadow.contact.character.alpha must be 0..maxAlpha');
  if (!(Ch.radius >= 1 && Ch.radius <= 1.4)) e.push('shadow.contact.character.radius must be 1..1.4 x the marker radius');
  if (!(Ch.core >= 0 && Ch.core < 1 && Ch.drone >= 0 && Ch.drone <= 1)) e.push('shadow.contact.character.core must be 0..<1 and drone 0..1');
  if (!(S.litReduce >= 0 && S.litReduce <= 1)) e.push('shadow.contact.litReduce must be 0..1');
  const D = t.light.dark, ds = D && D.styles[D.style];
  if (ds && ds.alpha && !(S.maxAlpha < ds.alpha)) e.push(`shadow.contact.maxAlpha must stay below the DARK style alpha ${ds.alpha}, so a shadow never reads as hiding dark`);
  const o = (t.draw || {}).order || [], i = o.indexOf('shadow.contact');
  if (!(i > o.indexOf('floor.texture') && i < o.indexOf('props.under'))) e.push('draw.order: shadow.contact must sit after floor.texture and before props.under');
  return e;
}

// Interactables must read apart from props at a glance (owner 2026-12-16): one treatment layer props never use.
function checkInteractive(t, col, in01) {
  const I = t.interactive; if (!I) return ['interactive is required (halo, lift, ping and prompt look of usable things)'];
  const e = [];
  if (I.tag !== (t.draw || {}).overLightTag) e.push('interactive.tag must equal draw.overLightTag');
  col('interactive.tone.default', I.tone.default); I.tone.byTag.forEach((b, i) => col(`interactive.tone.byTag[${i}].color`, b.color));
  const ids = new Set();
  for (const r of I.tiers || []) {
    if (ids.has(r.id)) e.push(`interactive.tiers: duplicate id ${r.id}`); ids.add(r.id);
    if (!(Array.isArray(r.tags) && r.tags.length)) e.push(`interactive.tiers.${r.id}.tags must list at least one tag`);
    if (!(r.halo >= 0 && r.halo <= 0.6)) e.push(`interactive.tiers.${r.id}.halo must be 0..0.6 tile beyond the icon`);
    in01(`interactive.tiers.${r.id}.haloAlpha`, r.haloAlpha);
  }
  in01('interactive.haloCore', I.haloCore); in01('interactive.breath.amp', I.breath.amp); in01('interactive.ping.alpha', I.ping.alpha);
  if (!(I.ping.durS < I.ping.periodS)) e.push('interactive.ping.durS must be shorter than periodS');
  if (!(I.ping.line in t.lines)) e.push('interactive.ping.line not in lines');
  col('interactive.lift.color', I.lift.color); in01('interactive.lift.alpha', I.lift.alpha);
  col('interactive.prompt.bracket.color', I.prompt.bracket.color);
  if (!(I.prompt.facingDeg > 0 && I.prompt.facingDeg <= 90)) e.push('interactive.prompt.facingDeg must be 0..90');
  return e;
}

// Polish pass (owner 2026-12-17: "polish 2D like anything"): motion, feedback beats, camera and HUD. Every colour and line
// must resolve, times must be positive, and HUD text must pass WCAG AA on its panel even with a light wall showing through.
function checkPolish(t, col, in01) {
  const e = [], M = t.motion, F = t.fx, K = t.camera, H = t.hud;
  if (!M || !F || !K) return ['motion, fx and camera are required (polish pass)'];
  const line = (w, v) => { if (!(v in t.lines)) e.push(`${w}: line "${v}" not in lines`); };
  const pos = (w, v) => { if (!(typeof v === 'number' && v > 0)) e.push(`${w} must be > 0`); };
  const T = M.turn; for (const k of ['playerMaxDegS', 'playerRate', 'npcMaxDegS', 'npcRate', 'headMaxDegS', 'headRate', 'headMaxDeg']) pos('motion.turn.' + k, T[k]);
  if (!(T.headScanDeg < T.headMaxDeg)) e.push('motion.turn.headScanDeg must stay inside headMaxDeg');
  if (!(M.gait.crouchTilesS < M.gait.walkTilesS && M.gait.walkTilesS < M.gait.runTilesS)) e.push('motion.gait needs crouch < walk < run');
  pos('motion.stride.tiles', M.stride.tiles);
  for (const g of ['walk', 'run', 'crouch']) { if (!(M[g].bob >= 0 && M[g].bob <= 0.08)) e.push(`motion.${g}.bob must be 0..0.08 (a pulse, not a hop)`); if (!(M[g].swayDeg >= 0 && M[g].swayDeg <= 15)) e.push(`motion.${g}.swayDeg must be 0..15`); }
  if (!(M.idle.breathAmp >= 0 && M.idle.breathAmp <= 0.03)) e.push('motion.idle.breathAmp must be 0..0.03');
  if (!(M.shoulders.r > 0 && M.shoulders.r < 1)) e.push('motion.shoulders.r must be inside the outline (0..1 of the marker radius)');
  line('motion.shoulders.line', M.shoulders.line); in01('motion.shoulders.alpha', M.shoulders.alpha);
  col('motion.dust.color', M.dust.color); in01('motion.dust.alpha', M.dust.alpha);
  line('motion.down.line', M.down.line); line('motion.down.markLine', M.down.markLine); line('motion.drag.gripLine', M.drag.gripLine);
  if (!(M.drag.trail > M.down.headX + M.down.headR)) e.push('motion.drag.trail must keep the dragged head clear of the body centre');
  if (!['curious', 'suspicious', 'alerting', 'spotted'].includes(M.alert.fromStage)) e.push('motion.alert.fromStage must be a detection stage');
  pos('fx.stagePop.s', F.stagePop.s); pos('fx.door.swingS', F.door.swingS); pos('fx.puff.s', F.puff.s); pos('fx.pickup.s', F.pickup.s); pos('fx.device.s', F.device.s); pos('fx.unlock.s', F.unlock.s);
  if (!(F.spotted.flashS < t.detect.spotted.holdS)) e.push('fx.spotted.flashS must be shorter than detect.spotted.holdS (the beat stays short)');
  if (!(F.caught.freezeS > 0 && F.caught.freezeS <= 0.5)) e.push('fx.caught.freezeS must be 0..0.5 s');
  for (const [w, c] of [['fx.caught.color', F.caught.color], ['fx.caught.ring', F.caught.ring], ['fx.throw.shadow', F.throw.shadow], ['fx.puff.color', F.puff.color], ['fx.shards.color', F.shards.color], ['fx.device.color', F.device.color], ['fx.unlock.color', F.unlock.color]]) col(w, c);
  for (const [w, l] of [['fx.caught.ringLine', F.caught.ringLine], ['fx.shards.line', F.shards.line], ['fx.device.line', F.device.line], ['fx.pickup.line', F.pickup.line], ['fx.unlock.line', F.unlock.line]]) line(w, l);
  const st = F.lightOn.steps; if (!(st[0][0] === 0 && st[st.length - 1][1] === 1 && st[st.length - 1][0] < F.lightOn.s && st.every((p, i) => !i || p[0] > st[i - 1][0]))) e.push('fx.lightOn.steps must start at 0, rise in time and end on 1 before fx.lightOn.s');
  if (!(F.shake.spotted <= 0.1 && F.shake.shot <= 0.15)) e.push('fx.shake must stay tiny (spotted <= 0.1, shot <= 0.15 tile)');
  for (const k of ['followRate', 'lookAheadRate', 'zoomS']) pos('camera.' + k, K[k]);
  if (!(K.lookAheadTiles >= 0 && K.lookAheadTiles <= 3)) e.push('camera.lookAheadTiles must be 0..3');
  const R = t.noise.ring; if (!(R.lifeBase > 0 && R.lifePerTile >= 0 && Array.isArray(R.alphaByLevel))) e.push('noise.ring needs lifeBase, lifePerTile and alphaByLevel');
  // HUD contrast: panel composited over the lightest wall band, the worst case under a HUD panel
  const c = k => { const h = t.colors[k]; return h ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : null; };
  const lum = rgb => { const [r, g, b] = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const panel = c(H.panel), wall = c('wall.band');
  if (!panel) return e.concat(['hud.panel colour missing']);
  const under = panel.map((v, i) => v * H.panelAlpha + wall[i] * (1 - H.panelAlpha)), Lb = lum(under);
  const texts = [['hud.text', H.text], ['hud.textDim', H.textDim], ['hud.lightMeter.text', H.lightMeter.text], ['hud.lightMeter.textHidden', H.lightMeter.textHidden],
    ...Object.entries(t.detect.stages).map(([k, s]) => [`detect.stages.${k}.color`, s.color])];
  for (const [w, k] of texts) { const rgb = c(k); if (!rgb) { e.push(`${w}: colour "${k}" missing`); continue; } const L = lum(rgb), r = (Math.max(L, Lb) + 0.05) / (Math.min(L, Lb) + 0.05); if (r < H.minContrast) e.push(`${w} ${k}: contrast ${r.toFixed(2)} on the HUD panel, below ${H.minContrast}`); }
  if (!(H.textPx >= 14)) e.push('hud.textPx must be at least 14 (packs/ui floor)');
  // room names are floor stencils (owner 2026-12-17: text on top of the map "makes no sense"): under props, quiet
  const LS = (t.label || {}).stencil, ord = (t.draw || {}).order || [];
  if (!LS || !(LS.alpha > 0 && LS.alpha <= 0.7 && LS.overviewAlpha >= LS.alpha && LS.overviewAlpha <= 1)) e.push('label.stencil needs 0 < alpha <= 0.7 and alpha <= overviewAlpha <= 1');
  if (!(ord.indexOf('labels') > ord.indexOf('floor.texture') && ord.indexOf('labels') < ord.indexOf('props.under'))) e.push('draw.order: labels are floor stencils, after floor.texture and before props.under');
  const OB = H.objective;
  if (!OB) e.push('hud.objective is required (briefing, world marker)');
  else { col('hud.objective.color', OB.color); for (const k of ['briefingS', 'nearTiles', 'whereS', 'diamondPx']) pos('hud.objective.' + k, OB[k]); }
  return e;
}
