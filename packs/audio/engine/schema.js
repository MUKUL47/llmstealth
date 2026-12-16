// Shared by the engine (runtime guard) and scripts/build.js (validator).
export const CATEGORIES = ['ui', 'foley', 'gadget', 'alert', 'ambience'];
export const BUSES = ['sfx', 'ui', 'music', 'ambience'];
export const CATEGORY_BUS = { ui: 'ui', foley: 'sfx', gadget: 'sfx', alert: 'sfx', ambience: 'ambience' };
export const WAVES = ['sine', 'square', 'sawtooth', 'triangle'];
export const NOISES = ['white', 'pink', 'brown'];
export const FILTER_TYPES = ['lowpass', 'highpass', 'bandpass', 'notch', 'peaking', 'lowshelf', 'highshelf'];

const RECIPE_KEYS = ['id', 'category', 'tags', 'description', 'bus', 'gain', 'pitchSemis', 'cooldown', 'maxVoices', 'spatial', 'layers'];
const LAYER_KEYS = ['type', 'wave', 'noise', 'freq', 'freqEnd', 'curve', 'detune', 'fm', 'env', 'gain', 'delay', 'repeat', 'filter', 'pan', 'am'];
const ENV_KEYS = ['a', 'd', 's', 'hold', 'r'];

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
// A "range" is a number or [min, max]; the engine draws a fresh value from it on every play.
export const isRange = (v) => isNum(v) || (Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]) && v[0] <= v[1]);
const hi = (v) => (Array.isArray(v) ? v[1] : v);
const lo = (v) => (Array.isArray(v) ? v[0] : v);

function checkKeys(obj, allowed, where, errs) {
  for (const k of Object.keys(obj)) if (!allowed.includes(k)) errs.push(`${where}: unknown key "${k}"`);
}
function checkRange(v, where, errs, { min = -Infinity, max = Infinity } = {}) {
  if (!isRange(v)) return errs.push(`${where}: must be a number or [min,max] with min<=max`);
  if (lo(v) < min || hi(v) > max) errs.push(`${where}: out of bounds [${min},${max}]`);
}

export function validateRecipe(r, { musicVoice = false } = {}) {
  const errs = [];
  if (!r || typeof r !== 'object') return ['recipe is not an object'];
  const w = `sound "${r.id}"`;
  if (!musicVoice) {
    checkKeys(r, RECIPE_KEYS, w, errs);
    if (typeof r.id !== 'string' || !/^[a-z0-9]+(\.[a-z0-9_]+)+$/.test(r.id)) errs.push(`${w}: id must look like "group.name"`);
    if (!CATEGORIES.includes(r.category)) errs.push(`${w}: category must be one of ${CATEGORIES.join(',')}`);
    if (!Array.isArray(r.tags) || r.tags.some((t) => typeof t !== 'string')) errs.push(`${w}: tags must be a string array`);
    if (r.bus !== undefined && !BUSES.includes(r.bus)) errs.push(`${w}: unknown bus`);
    if (r.gain !== undefined) checkRange(r.gain, `${w} gain`, errs, { min: 0, max: 2 });
    if (r.pitchSemis !== undefined) checkRange(r.pitchSemis, `${w} pitchSemis`, errs, { min: -36, max: 36 });
    if (r.cooldown !== undefined) checkRange(r.cooldown, `${w} cooldown`, errs, { min: 0, max: 30 });
    if (r.maxVoices !== undefined && !(Number.isInteger(r.maxVoices) && r.maxVoices > 0)) errs.push(`${w}: maxVoices must be a positive integer`);
    if (r.spatial !== undefined && r.spatial !== false) {
      if (typeof r.spatial !== 'object') errs.push(`${w}: spatial must be false or {ref,max}`);
      else if (!(r.spatial.ref > 0 && r.spatial.max > r.spatial.ref)) errs.push(`${w}: spatial needs 0 < ref < max`);
    }
  }
  if (!Array.isArray(r.layers) || r.layers.length === 0) return [...errs, `${w}: needs at least one layer`];
  r.layers.forEach((l, i) => {
    const lw = `${w} layer ${i}`;
    checkKeys(l, LAYER_KEYS, lw, errs);
    if (l.type === 'osc') {
      if (!WAVES.includes(l.wave)) errs.push(`${lw}: wave must be one of ${WAVES.join(',')}`);
      if (l.freq === 'note') {
        if (!musicVoice) errs.push(`${lw}: freq "note" is only valid in music voices`);
      } else if (l.freq === undefined) errs.push(`${lw}: osc needs freq`);
      else checkRange(l.freq, `${lw} freq`, errs, { min: 10, max: 20000 });
      if (l.freqEnd !== undefined) checkRange(l.freqEnd, `${lw} freqEnd`, errs, { min: 10, max: 20000 });
      if (l.fm) {
        checkKeys(l.fm, ['ratio', 'depth'], `${lw} fm`, errs);
        checkRange(l.fm.ratio, `${lw} fm.ratio`, errs, { min: 0.01, max: 32 });
        checkRange(l.fm.depth, `${lw} fm.depth`, errs, { min: 0, max: 5000 });
      }
    } else if (l.type === 'noise') {
      if (!NOISES.includes(l.noise)) errs.push(`${lw}: noise must be one of ${NOISES.join(',')}`);
    } else errs.push(`${lw}: type must be "osc" or "noise"`);
    if (l.curve !== undefined && !['exp', 'lin'].includes(l.curve)) errs.push(`${lw}: curve must be exp or lin`);
    if (l.detune !== undefined) checkRange(l.detune, `${lw} detune`, errs, { min: -2400, max: 2400 });
    if (l.gain !== undefined) checkRange(l.gain, `${lw} gain`, errs, { min: 0, max: 2 });
    if (l.delay !== undefined) checkRange(l.delay, `${lw} delay`, errs, { min: 0, max: 10 });
    if (l.pan !== undefined) checkRange(l.pan, `${lw} pan`, errs, { min: -1, max: 1 });
    if (l.env) {
      checkKeys(l.env, ENV_KEYS, `${lw} env`, errs);
      for (const k of ENV_KEYS) {
        if (l.env[k] === undefined) continue;
        if (k === 'hold' && l.env[k] === 'dur') { if (!musicVoice) errs.push(`${lw}: hold "dur" is only valid in music voices`); continue; }
        checkRange(l.env[k], `${lw} env.${k}`, errs, { min: 0, max: k === 's' ? 1 : 10 });
      }
    }
    if (l.repeat) {
      checkKeys(l.repeat, ['count', 'interval', 'decay'], `${lw} repeat`, errs);
      checkRange(l.repeat.count, `${lw} repeat.count`, errs, { min: 1, max: 64 });
      checkRange(l.repeat.interval, `${lw} repeat.interval`, errs, { min: 0.005, max: 5 });
      if (l.repeat.decay !== undefined) checkRange(l.repeat.decay, `${lw} repeat.decay`, errs, { min: 0, max: 1.5 });
    }
    if (l.am) {
      checkKeys(l.am, ['rate', 'depth'], `${lw} am`, errs);
      checkRange(l.am.rate, `${lw} am.rate`, errs, { min: 0.1, max: 200 });
      checkRange(l.am.depth, `${lw} am.depth`, errs, { min: 0, max: 1 });
    }
    if (l.filter) {
      const fs = Array.isArray(l.filter) ? l.filter : [l.filter];
      if (fs.length > 4) errs.push(`${lw}: at most 4 filters`);
      fs.forEach((f, j) => {
        checkKeys(f, ['type', 'freq', 'freqEnd', 'q', 'gainDb'], `${lw} filter ${j}`, errs);
        if (!FILTER_TYPES.includes(f.type)) errs.push(`${lw} filter ${j}: bad type`);
        checkRange(f.freq, `${lw} filter ${j} freq`, errs, { min: 20, max: 20000 });
        if (f.freqEnd !== undefined) checkRange(f.freqEnd, `${lw} filter ${j} freqEnd`, errs, { min: 20, max: 20000 });
        if (f.q !== undefined) checkRange(f.q, `${lw} filter ${j} q`, errs, { min: 0.1, max: 40 });
      });
    }
  });
  return errs;
}

// Upper bound in seconds, so the manifest can show lengths and the engine can size voice lifetimes.
export function maxDuration(r) {
  let end = 0;
  for (const l of r.layers) {
    const e = l.env || {};
    const len = (hi(e.a ?? 0.005)) + hi(e.d ?? 0.1) + (e.hold === 'dur' ? 0 : hi(e.hold ?? 0)) + hi(e.r ?? 0.02);
    const reps = l.repeat ? hi(l.repeat.count) : 1;
    const step = l.repeat ? hi(l.repeat.interval) : 0;
    end = Math.max(end, hi(l.delay ?? 0) + (reps - 1) * step + len);
  }
  return +end.toFixed(3);
}

export function validateEvents(ev, soundIds) {
  const errs = [];
  if (!ev || typeof ev.events !== 'object') return ['events.json: missing "events" object'];
  for (const [type, rules] of Object.entries(ev.events)) {
    if (!Array.isArray(rules)) { errs.push(`event "${type}": rules must be an array`); continue; }
    rules.forEach((rule, i) => {
      const w = `event "${type}" rule ${i}`;
      checkKeys(rule, ['when', 'play', 'chance', 'volume', 'pos', 'tension', 'note'], w, errs);
      if (rule.play === undefined && !rule.tension) errs.push(`${w}: needs "play" or "tension"`);
      for (const id of [].concat(rule.play ?? [])) if (!soundIds.has(id)) errs.push(`${w}: unknown sound "${id}"`);
      if (rule.chance !== undefined && !(rule.chance >= 0 && rule.chance <= 1)) errs.push(`${w}: chance must be 0..1`);
      if (rule.tension) {
        checkKeys(rule.tension, ['floor', 'hold'], `${w} tension`, errs);
        if (!(rule.tension.floor >= 0 && rule.tension.floor <= 1)) errs.push(`${w}: tension.floor must be 0..1`);
      }
    });
  }
  return errs;
}

export function validateMusic(m) {
  const errs = [];
  const w = `music "${m?.id}"`;
  if (!m || typeof m.id !== 'string') return ['music file without id'];
  for (const k of ['bpm', 'root', 'scale', 'progression', 'layers']) if (m[k] === undefined) errs.push(`${w}: missing "${k}"`);
  if (errs.length) return errs;
  if (!isRange(m.bpm) || !Array.isArray(m.bpm)) errs.push(`${w}: bpm must be [slow, fast]`);
  if (!Array.isArray(m.scale) || !m.scale.every(isNum)) errs.push(`${w}: scale must be semitone numbers`);
  if (!Array.isArray(m.progression) || !m.progression.every(Number.isInteger)) errs.push(`${w}: progression must be scale-degree integers`);
  m.layers.forEach((l, i) => {
    const lw = `${w} layer ${l.id ?? i}`;
    if (!['pad', 'steps'].includes(l.kind)) errs.push(`${lw}: kind must be pad or steps`);
    if (!Array.isArray(l.fade) || l.fade.some((p) => !(Array.isArray(p) && p.length === 2))) errs.push(`${lw}: fade must be [[tension,gain],...]`);
    if (l.kind === 'steps' && !(Array.isArray(l.pattern) && l.pattern.length === 16)) errs.push(`${lw}: pattern needs 16 steps`);
    if (l.kind === 'pad' && !Array.isArray(l.chord)) errs.push(`${lw}: pad needs chord degrees`);
    errs.push(...validateRecipe({ id: `${m.id}/${l.id}`, layers: l.voice }, { musicVoice: true }));
  });
  return errs;
}
