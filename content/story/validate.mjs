import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const write = process.argv.includes('--write');
const errors = [];
const warnings = [];
const err = (f, m) => errors.push(`${f}: ${m}`);
const warn = (f, m) => warnings.push(`${f}: ${m}`);

const readJson = (rel) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
  } catch (e) {
    err(rel, `cannot read or parse (${e.message})`);
    return null;
  }
};
const listJson = (dir) => {
  const full = path.join(root, dir);
  return fs.existsSync(full) ? fs.readdirSync(full).filter((f) => f.endsWith('.json')).sort() : [];
};

const cfg = readJson('config.json');
const strings = readJson('strings/en.json');
const campaign = readJson('campaign.json');
if (!cfg || !strings || !campaign) finish();

const idRe = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const tokens = strings.tokens || {};
const allowed = new Set(cfg.placeholders);

// Chatter is filled by the chatter reader, which knows only these plus the string tokens; anything else would reach a bubble raw.
const chatterTokens = new Set(['other', 'room', ...Object.keys(tokens)]);
function checkChatterTokens(f, where, text) {
  for (const m of String(text).matchAll(/\{(\w+)\}/g)) if (!chatterTokens.has(m[1])) err(f, `${where}: {${m[1]}} is never filled in chatter`);
}
const resolved = (text) =>
  text.replace(/\{(\w+)\}/g, (_, k) => tokens[k] ?? 'x'.repeat(cfg.placeholderSampleChars));

function checkText(f, where, text, max) {
  if (typeof text !== 'string' || !text.trim()) return err(f, `${where}: empty or not a string`);
  for (const m of text.matchAll(/\{(\w+)\}/g)) {
    if (!allowed.has(m[1])) err(f, `${where}: unknown placeholder {${m[1]}}`);
  }
  if (/[{}]/.test(text.replace(/\{\w+\}/g, ''))) err(f, `${where}: stray brace`);
  const len = resolved(text).length;
  if (len > max) err(f, `${where}: ${len} chars, max ${max}`);
}

for (const [k, t] of Object.entries((strings.lantern || {}).cards || {})) checkText('strings/en.json', `lantern.cards.${k}`, t, cfg.limits.briefingLineChars);
for (const [ch, byStyle] of Object.entries(strings.receipt || {})) {
  for (const k of ['ghost', 'nonLethal', 'lethal']) checkText('strings/en.json', `receipt.${ch}.${k}`, byStyle[k], cfg.limits.debriefLineChars);
}

const checkLines = (f, where, arr, [min, max], maxChars) => {
  if (!Array.isArray(arr) || arr.length < min || arr.length > max) {
    return err(f, `${where}: needs ${min} to ${max} lines`);
  }
  arr.forEach((t, i) => checkText(f, `${where}[${i}]`, t, maxChars));
};

// Run-reactive story fields shared by level files and the prologue mission. `res` resolves strings paths for the mission.
const DEBRIEF_KEYS = ['lethal', 'missedCall', 'gate', 'early', 'witness', 'spotted', 'rewound'];
const REMARK_WHEN = ['style', 'spottedBy', 'witness', 'rewound', 'allOptional', 'spotted'];
const RADIO_ON = ['firstRead', 'near', 'exitNoOptional', 'idle', 'failTwice'];
const strPath = (v) => (typeof v === 'string' && /^[a-z0-9]+(\.[A-Za-z0-9]+)+$/.test(v) ? v.split('.').reduce((o, k) => (o ? o[k] : undefined), strings) : v);
function checkReactive(f, l, res = (v) => v) {
  for (const [k, lines] of Object.entries(l.debriefBy || {})) {
    if (!DEBRIEF_KEYS.includes(k)) err(f, `debriefBy: unknown key "${k}" (known: ${DEBRIEF_KEYS.join(', ')})`);
    checkLines(f, `debriefBy.${k}`, Array.isArray(lines) ? lines.map(res) : lines, cfg.limits.debriefLines, cfg.limits.debriefLineChars);
  }
  if (l.remark !== undefined) checkText(f, 'remark', res(l.remark), cfg.limits.debriefLineChars);
  if (l.uncounted !== undefined) checkText(f, 'uncounted', res(l.uncounted), cfg.limits.debriefLineChars);
  if (l.exitsLine !== undefined) checkText(f, 'exitsLine', res(l.exitsLine), 30);
  for (const [i, r] of (l.remarks || []).entries()) {
    for (const k of Object.keys(r.when || {})) if (!REMARK_WHEN.includes(k)) err(f, `remarks[${i}]: unknown fact "${k}" (known: ${REMARK_WHEN.join(', ')})`);
    if (!Object.keys(r.when || {}).length) err(f, `remarks[${i}]: needs at least one fact in when`);
    checkText(f, `remarks[${i}]`, res(r.text), cfg.limits.debriefLineChars);
  }
  // A remark names the person; the debrief lines speak about the night. A remark that repeats a slip line prints twice.
  const slip = [...(l.debrief || []), ...Object.values(l.debriefBy || {}).flat()].map(res).filter((x) => typeof x === 'string');
  for (const [w, r] of [['remark', l.remark], ...(l.remarks || []).map((x, i) => [`remarks[${i}]`, x.text])]) {
    if (typeof res(r) !== 'string') continue;
    const near = slip.find((d) => wordOverlap(res(r), d) >= 0.6);
    if (near) err(f, `${w}: "${res(r)}" repeats the debrief line "${near}"`);
  }
  if (l.close !== undefined) {
    for (const k of ['title', 'nextRef', 'nextTitle', 'stamp', 'pencil', 'line']) if (typeof l.close[k] !== 'string' || !l.close[k].trim()) err(f, `close.${k} is required`);
    for (const k of ['pencil', 'matched', 'partial']) if (l.close[k] !== undefined) checkText(f, `close.${k}`, l.close[k], cfg.limits.intelChars);
  }
  const c = l.contract || {};
  for (const k of ['pencil', 'stamp', 'clause']) if (c[k] !== undefined) checkText(f, `contract.${k}`, res(c[k]), cfg.limits.intelChars);
  const seenOn = new Set();
  for (const [i, r] of (l.radio || []).entries()) {
    if (!RADIO_ON.includes(r.on)) err(f, `radio[${i}]: unknown trigger "${r.on}"`);
    if (r.on === 'near' && !(typeof r.target === 'string' && idRe.test(r.target))) err(f, `radio[${i}]: near needs a map entity target`);
    const key = `${r.on}:${r.target ?? ''}`;
    if (seenOn.has(key)) err(f, `radio[${i}]: duplicate trigger ${key}`);
    seenOn.add(key);
    checkText(f, `radio[${i}]`, res(r.text), cfg.limits.intelChars);
  }
  if ((l.radio || []).length > 5) err(f, 'radio: at most 5 lines per level');
  for (const [k, v] of Object.entries(l.itemNames || {})) checkText(f, `itemNames.${k}`, res(v), 40);
  for (const [k, v] of Object.entries(l.exitNames || {})) {
    if (!idRe.test(k)) err(f, `exitNames: bad map entity "${k}"`);
    checkText(f, `exitNames.${k}`, res(v), 24);
  }
}

function wordOverlap(a, b) {
  const words = (t) => new Set(String(t).toLowerCase().match(/[a-z']+/g) || []);
  const A = words(a);
  const B = words(b);
  const common = [...A].filter((w) => B.has(w)).length;
  return common / Math.max(1, Math.min(A.size, B.size));
}

// A line that names a time of night must carry a when.clock window on a clock level, or it plays at the wrong minute.
const TIME_WORDS = /\b(\d{1,2}:\d{2}|(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)( o'clock| fifty| forty| thirty)|(five|ten|twenty|quarter|half) (past|to)\b|(ends|starts|opens|at|till|until) (one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b)/i;
function checkClockWhen(f, where, when) {
  const c = (when || {}).clock;
  if (c === undefined) return;
  const ok = (v) => v === undefined || /^\d{1,2}:\d{2}(:\d{2})?$/.test(v);
  if (typeof c !== 'object' || (c.after === undefined && c.before === undefined) || !ok(c.after) || !ok(c.before)) err(f, `${where}: when.clock needs after and/or before as HH:MM[:SS]`);
}

for (const c of campaign.chapters) {
  for (const k of ['task', 'twist']) if (typeof c[k] !== 'string' || !c[k].trim()) err('campaign.json', `chapter ${c.id} needs ${k}`);
}
const chapterIds = new Set(campaign.chapters.map((c) => c.id));
const campaignLevelIds = new Set(campaign.chapters.flatMap((c) => c.levels));
// The prologue is a full mission file (missions/<id>.json), played before chapter 1.
const prologue = campaign.prologue || null;
if (prologue) {
  if (!idRe.test(prologue.id || '')) err('campaign.json', `bad prologue id ${prologue.id}`);
  const pm = readJson(prologue.mission || '');
  if (pm && pm.id !== prologue.id) err('campaign.json', `prologue mission id "${pm.id}" does not match "${prologue.id}"`);
  if (pm && pm.ledger) checkLedger(prologue.mission, pm.ledger);
  if (pm) {
    checkReactive(prologue.mission, pm, strPath);
    for (const it of pm.items || []) if (it.name !== undefined) checkText(prologue.mission, `items.${it.id}.name`, strPath(it.name), 40);
    for (const [i, d] of (pm.debrief || []).entries()) checkText(prologue.mission, `debrief[${i}]`, strPath(d), cfg.limits.debriefLineChars);
  }
  campaignLevelIds.add(prologue.id);
}
const levelChapter = new Map(campaign.chapters.flatMap((c) => c.levels.map((l) => [l, c.id])));
for (const c of campaign.chapters) {
  c.levels.forEach((l) => idRe.test(l) || err('campaign.json', `bad level id ${l}`));
}

const poolFiles = listJson('chatter');
const charFiles = listJson('characters');
const levelFiles = listJson('levels');
const poolIds = new Set(poolFiles.map((f) => f.slice(0, -5)));
const charIds = new Set(charFiles.map((f) => f.slice(0, -5)));
const levelIds = new Set(levelFiles.map((f) => f.slice(0, -5)));

const seenRefs = new Set();
const neverOf = new Map();
const neverRe = (ws) => (Array.isArray(ws) && ws.length ? new RegExp(`\\b(${ws.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i') : null);
const levels = [];
const characters = [];
const pools = [];
const usedPools = new Set();
const voiceLines = [];
const poolLines = [];

for (const file of levelFiles) {
  const rel = `levels/${file}`;
  const l = readJson(rel);
  if (!l) continue;
  const id = file.slice(0, -5);
  if (l.id !== id) err(rel, `id "${l.id}" must match filename`);
  if (!campaignLevelIds.has(id)) err(rel, 'id not in campaign.json');
  if (l.chapter !== levelChapter.get(id)) err(rel, `chapter "${l.chapter}" does not match campaign.json`);
  if (!chapterIds.has(l.chapter)) err(rel, `unknown chapter ${l.chapter}`);
  checkText(rel, 'title', l.title, cfg.limits.titleChars);
  checkText(rel, 'location', l.location, cfg.limits.titleChars + 20);
  checkLines(rel, 'briefing', l.briefing, cfg.limits.briefingLines, cfg.limits.briefingLineChars);
  checkLines(rel, 'debrief', l.debrief, cfg.limits.debriefLines, cfg.limits.debriefLineChars);

  const objIds = Object.keys(l.objectivesText || {});
  if (!objIds.length) err(rel, 'objectivesText needs at least one objective');
  const optIds = Object.keys(l.optionalText || {});
  for (const k of [...objIds, ...optIds]) if (!idRe.test(k)) err(rel, `bad objective id "${k}"`);
  for (const k of objIds) if (optIds.includes(k)) err(rel, `objective "${k}" is both main and optional`);
  for (const k of objIds) checkText(rel, `objectivesText.${k}`, l.objectivesText[k], cfg.limits.objectiveChars);
  for (const k of optIds) checkText(rel, `optionalText.${k}`, l.optionalText[k], cfg.limits.objectiveChars);

  if (!Array.isArray(l.stars) || l.stars.length !== 3) err(rel, 'stars needs exactly 3 entries');
  else {
    l.stars.forEach((s, i) => {
      if (s.star !== i + 1) err(rel, `stars[${i}].star must be ${i + 1}`);
      if (!cfg.starKinds.includes(s.kind)) err(rel, `stars[${i}] unknown kind "${s.kind}"`);
      if (i === 0 && s.kind !== 'finish') err(rel, 'star 1 must be kind "finish"');
      if (i > 0 && s.kind === 'finish') err(rel, `stars[${i}] cannot be "finish"`);
      if (s.kind === 'time' && !(s.params && s.params.seconds > 0)) err(rel, `stars[${i}] time needs params.seconds`);
      if (s.kind === 'allOptional' && !optIds.length) err(rel, `stars[${i}] allOptional but no optional objectives`);
      checkText(rel, `stars[${i}].text`, s.text, cfg.limits.starChars);
      for (const m of String(s.text).matchAll(/\{(\w+)\}/g)) {
        if (!(s.params && m[1] in s.params)) err(rel, `stars[${i}] placeholder {${m[1]}} has no params value`);
      }
    });
    const kinds = l.stars.map((s) => s.kind);
    if (new Set(kinds).size !== kinds.length) warn(rel, 'duplicate star kinds');
  }

  if (!l.contract) err(rel, 'contract block missing');
  else checkContract(rel, l, optIds);

  for (const [k, t] of Object.entries(l.itemNotes || {})) {
    if (!idRe.test(k)) err(rel, `bad item id "${k}"`);
    checkText(rel, `itemNotes.${k}`, t, cfg.limits.itemNoteChars);
  }
  for (const g of [...(l.issued || []), ...((l.unlocks || {}).gadgets || [])]) {
    if (!cfg.gadgets.includes(g)) err(rel, `unknown gadget "${g}"`);
  }
  for (const u of (l.unlocks || {}).levels || []) {
    if (!campaignLevelIds.has(u)) err(rel, `unlocks unknown level "${u}"`);
  }
  for (const c of l.characters || []) {
    if (!charIds.has(c)) err(rel, `unknown character "${c}"`);
    else {
      const cj = readJson(`characters/${c}.json`);
      if (cj && !(cj.levels || []).includes(id)) warn(rel, `character "${c}" does not list this level`);
    }
  }
  for (const p of l.chatterPools || []) {
    usedPools.add(p);
    if (!poolIds.has(p)) err(rel, `unknown chatter pool "${p}"`);
  }
  for (const [entity, who] of Object.entries(l.cast || {})) {
    if (!idRe.test(entity)) err(rel, `cast: bad entity name "${entity}"`);
    if (!charIds.has(who)) err(rel, `cast: unknown character "${who}"`);
    else if (!(l.characters || []).includes(who)) warn(rel, `cast: "${who}" is not in characters`);
  }
  checkReactive(rel, l);
  if (l.ledger) checkLedger(rel, l.ledger);
  // The HUD clock strip shows its step labels through strings, so a label missing here would show as a raw key.
  const sidecar = path.join(root, '../../game/tools/maps', `${id}.design.json`);
  if (fs.existsSync(sidecar)) {
    let sc = null;
    try { sc = JSON.parse(fs.readFileSync(sidecar, 'utf8')); } catch { warn(rel, 'design sidecar does not parse'); }
    for (const st of sc?.clock?.steps || []) {
      if (st.label !== undefined && typeof strPath(st.label) !== 'string') err(rel, `clock step "${st.id}": label "${st.label}" not in strings`);
    }
  }
  levels.push({
    id,
    chapter: l.chapter,
    title: l.title,
    contract: l.contract && { ref: l.contract.ref, client: l.contract.client.name, type: l.contract.type, fee: l.contract.pay.fee },
    file: rel,
  });
}

for (const file of charFiles) {
  const rel = `characters/${file}`;
  const c = readJson(rel);
  if (!c) continue;
  const id = file.slice(0, -5);
  if (c.id !== id) err(rel, `id "${c.id}" must match filename`);
  if (!cfg.roles.includes(c.role)) err(rel, `unknown role "${c.role}"`);
  checkText(rel, 'name', c.name, 20);
  checkText(rel, 'bio', c.bio, cfg.limits.bioChars);
  if (!Array.isArray(c.traits) || !c.traits.length) err(rel, 'traits needs at least one entry');
  for (const l of c.levels || []) {
    if (!campaignLevelIds.has(l)) err(rel, `unknown level "${l}"`);
    else if (!levelIds.has(l) && l !== prologue?.id && campaign.chapters.find((x) => x.levels.includes(l)).status === 'written') {
      err(rel, `level "${l}" has no file`);
    }
  }
  for (const p of c.chatterPools || []) {
    if (!poolIds.has(p)) err(rel, `unknown chatter pool "${p}"`);
  }
  if (c.never !== undefined && !(Array.isArray(c.never) && c.never.every((x) => typeof x === 'string' && x))) err(rel, 'never must be a list of words');
  const nv = neverRe(c.never);
  if (nv) neverOf.set(id, nv);
  for (const [state, lines] of Object.entries(c.voice || {})) {
    // A voice line is a string or {text, when: {clock, event}}.
    const items = (Array.isArray(lines) ? lines : []).map((x) => (typeof x === 'string' ? { text: x, when: {} } : { text: x && x.text, when: (x && x.when) || {} }));
    for (const { text } of items) if (nv && typeof text === 'string' && nv.test(text)) err(rel, `voice.${state}: "${text}" uses a never word`);
    if (!cfg.guardStates.includes(state)) err(rel, `voice: unknown state "${state}"`);
    if (!items.length) err(rel, `voice.${state}: needs at least one line`);
    items.forEach(({ text, when }, i) => {
      checkText(rel, `voice.${state}[${i}]`, text, cfg.limits.chatterChars);
      checkClockWhen(rel, `voice.${state}[${i}]`, when);
      for (const e of when.event || []) if (!cfg.events.includes(e)) err(rel, `voice.${state}[${i}]: unknown event "${e}"`);
      voiceLines.push({ file: rel, char: id, where: `voice.${state}[${i}]`, text, when });
    });
  }
  characters.push({ id, name: c.name, role: c.role, file: rel, pools: c.chatterPools || [], levels: c.levels || [] });
}

for (const file of poolFiles) {
  const rel = `chatter/${file}`;
  const p = readJson(rel);
  if (!p) continue;
  const id = file.slice(0, -5);
  if (p.id !== id) err(rel, `id "${p.id}" must match filename`);
  if (!Array.isArray(p.lines) || !p.lines.length) {
    err(rel, 'lines needs at least one entry');
    continue;
  }
  const seen = new Set();
  const perState = Object.fromEntries(cfg.guardStates.map((s) => [s, 0]));
  for (const line of p.lines) {
    const w = `line "${line.id}"`;
    if (!idRe.test(line.id || '')) err(rel, `bad line id "${line.id}"`);
    if (seen.has(line.id)) err(rel, `duplicate line id "${line.id}"`);
    seen.add(line.id);
    checkText(rel, w, line.text, cfg.limits.chatterChars);
    checkChatterTokens(rel, w, line.text);
    const when = line.when || {};
    const states = when.state || [];
    if (!states.length) err(rel, `${w}: when.state is required`);
    for (const s of states) {
      if (!cfg.guardStates.includes(s)) err(rel, `${w}: unknown state "${s}"`);
      else perState[s]++;
    }
    for (const r of when.role || []) if (!cfg.roles.includes(r)) err(rel, `${w}: unknown role "${r}"`);
    for (const t of when.location || []) if (!cfg.locationTags.includes(t)) err(rel, `${w}: unknown location tag "${t}"`);
    for (const e of when.event || []) if (!cfg.events.includes(e)) err(rel, `${w}: unknown event "${e}"`);
    checkClockWhen(rel, w, when);
    poolLines.push({ file: rel, pool: id, where: w, text: line.text, when });
    if (line.weight !== undefined && !(line.weight > 0)) err(rel, `${w}: weight must be positive`);
  }
  // Overheard two-person talk: each line answers the one before, so the speakers alternate.
  for (const x of p.exchanges || []) {
    const w = `exchange "${x.id}"`;
    if (!idRe.test(x.id || '') || seen.has(x.id)) err(rel, `${w}: bad or duplicate id`);
    seen.add(x.id);
    if (x.cue !== undefined && !idRe.test(x.cue)) err(rel, `${w}: cue must be an id`);
    const pair = x.between || [];
    if (pair.length !== 2 || pair[0] === pair[1]) err(rel, `${w}: between needs two different characters`);
    for (const c of pair) if (!charIds.has(c)) err(rel, `${w}: unknown character "${c}"`);
    const lines = x.lines || [];
    if (lines.length < 3 || lines.length > 4) err(rel, `${w}: needs 3 to 4 lines`);
    lines.forEach((ln, i) => {
      if (!pair.includes(ln.by)) err(rel, `${w}[${i}]: speaker "${ln.by}" is not in between`);
      if (i > 0 && ln.by === lines[i - 1].by) err(rel, `${w}[${i}]: same speaker twice in a row`);
      checkText(rel, `${w}[${i}]`, ln.text, cfg.limits.chatterChars);
      checkChatterTokens(rel, `${w}[${i}]`, ln.text);
      const nv = neverOf.get(ln.by);
      if (nv && nv.test(ln.text)) err(rel, `${w}[${i}]: ${ln.by} never says "${ln.text.match(nv)[0]}"`);
    });
  }
  for (const s of cfg.guardStates) if (!perState[s]) warn(rel, `no lines for state "${s}"`);
  if (!usedPools.has(id)) warn(rel, 'pool not used by any level');
  pools.push({ id, lines: p.lines.length, file: rel });
}

// Clock levels (a design sidecar with a clock block): every line that can play there and names a time needs a window.
const clockLevels = levels.map((x) => x.id).filter((id) => {
  try {
    return !!JSON.parse(fs.readFileSync(path.join(root, '../../game/tools/maps', `${id}.design.json`), 'utf8')).clock;
  } catch {
    return false;
  }
});
for (const lid of clockLevels) {
  const lf = readJson(`levels/${lid}.json`) || {};
  const cast = new Set(lf.characters || []);
  const reach = new Set([...(lf.chatterPools || []), ...characters.filter((c) => cast.has(c.id)).flatMap((c) => c.pools)]);
  for (const v of voiceLines) if (cast.has(v.char) && TIME_WORDS.test(v.text) && !v.when.clock) err(v.file, `${v.where}: "${v.text}" names a time but has no when.clock (plays on clock level ${lid})`);
  for (const v of poolLines) if (reach.has(v.pool) && TIME_WORDS.test(v.text) && !v.when.clock) err(v.file, `${v.where}: "${v.text}" names a time but has no when.clock (pool plays on clock level ${lid})`);
}

const docs = readJson('documents.json');
const DOC_KINDS = ['stubs', 'sticky', 'slip', 'label', 'sign', 'whiteboard', 'card', 'terminal', 'paper'];
for (const [lid, entries] of Object.entries(docs || {})) {
  if (lid.startsWith('_')) continue;
  if (!levelIds.has(lid) && lid !== prologue?.id) err('documents.json', `unknown level "${lid}"`);
  const lf = levelIds.has(lid) ? readJson(`levels/${lid}.json`) : null;
  for (const [id, d] of Object.entries(entries)) {
    if (!DOC_KINDS.includes(d.kind)) err('documents.json', `${lid}.${id}: unknown kind "${d.kind}"`);
    if (d.note && lf && !(d.note in (lf.itemNotes || {}))) err('documents.json', `${lid}.${id}: note "${d.note}" not in itemNotes`);
    if (d.rows && !d.rows.every((r) => Array.isArray(r))) err('documents.json', `${lid}.${id}: rows must be arrays`);
    if (d.mark !== undefined && !(Number.isInteger(d.mark) && d.rows && d.mark >= 0 && d.mark < d.rows.length)) err('documents.json', `${lid}.${id}: mark must index a row`);
    const intelIds = ((lf || (lid === prologue?.id ? readJson(prologue.mission) : null) || {}).contract?.intel || []).map((n) => n.id);
    if (d.intel && !intelIds.includes(d.intel)) err('documents.json', `${lid}.${id}: intel "${d.intel}" is not in the contract`);
    if (d.asideClue && !d.aside) err('documents.json', `${lid}.${id}: asideClue without aside`);
    for (const [i, a] of (d.asideIf || []).entries()) {
      if (!Array.isArray(a.read) || !a.read.length) err('documents.json', `${lid}.${id}.asideIf[${i}]: read needs paper ids`);
      for (const r of a.read || []) {
        const [rl, rid] = String(r).includes(':') ? String(r).split(':') : [lid, r];
        if (!(docs[rl] && docs[rl][rid])) err('documents.json', `${lid}.${id}.asideIf[${i}]: no paper "${r}"`);
      }
      checkText('documents.json', `${lid}.${id}.asideIf[${i}]`, a.text, cfg.limits.intelChars);
    }
    for (const k of ['text', 'aside', 'title', 'foot']) {
      for (const m of String(d[k] ?? '').matchAll(/\{(\w+)\}/g)) if (!(m[1] in tokens)) err('documents.json', `${lid}.${id}.${k}: unknown token {${m[1]}}`);
    }
  }
}

for (const ch of campaign.chapters) {
  if (ch.status !== 'written') continue;
  for (const l of ch.levels) if (!levelIds.has(l)) err('campaign.json', `chapter ${ch.id} is written but "${l}" has no file`);
}

const manifest = {
  version: 1,
  lang: cfg.lang,
  ...(prologue ? { prologue } : {}),
  chapters: campaign.chapters.map((c) => ({
    id: c.id,
    title: c.title,
    task: c.task,
    status: c.status,
    levels: c.levels.map((l) => ({ id: l, written: levelIds.has(l) })),
  })),
  levels,
  characters,
  chatter: pools,
};
const manifestText = JSON.stringify(manifest, null, 2) + '\n';
const manifestPath = path.join(root, 'manifest.json');
if (write) fs.writeFileSync(manifestPath, manifestText);
else if (!fs.existsSync(manifestPath) || fs.readFileSync(manifestPath, 'utf8') !== manifestText) {
  err('manifest.json', 'stale or missing, run: node validate.mjs --write');
}

finish();

function checkContract(rel, l, optIds) {
  const c = l.contract;
  const L = cfg.limits;
  if (!/^[A-Z]{2}-\d{4}$/.test(c.ref || '')) err(rel, 'contract.ref must look like HO-0101');
  else if (seenRefs.has(c.ref)) err(rel, `duplicate contract ref ${c.ref}`);
  else seenRefs.add(c.ref);
  if (!cfg.contractTypes.includes(c.type)) err(rel, `contract.type unknown "${c.type}"`);
  checkText(rel, 'contract.client.name', (c.client || {}).name, L.clientNameChars);
  checkText(rel, 'contract.client.presentedAs', (c.client || {}).presentedAs, L.clientNoteChars);
  checkText(rel, 'contract.summary', c.summary, L.summaryChars);
  checkLines(rel, 'contract.dossier', c.dossier, L.dossierLines, L.dossierLineChars);
  const pay = c.pay || {};
  if (!Number.isInteger(pay.fee) || pay.fee <= 0) err(rel, 'contract.pay.fee must be a positive integer');
  const bonusStars = new Set();
  for (const b of pay.bonuses || []) {
    const s = (l.stars || [])[b.star - 1];
    if (!s || b.star < 2) err(rel, `bonus star ${b.star} must be 2 or 3 and exist`);
    else if (s.kind !== b.kind) err(rel, `bonus star ${b.star} kind "${b.kind}" does not match star kind "${s.kind}"`);
    if (!Number.isInteger(b.amount) || b.amount <= 0) err(rel, `bonus star ${b.star} amount must be a positive integer`);
    if (bonusStars.has(b.star)) err(rel, `duplicate bonus for star ${b.star}`);
    bonusStars.add(b.star);
  }
  (l.stars || []).forEach((s) => {
    if (s.star > 1 && !bonusStars.has(s.star)) warn(rel, `star ${s.star} has no bonus`);
  });
  const ids = new Set();
  for (const n of c.intel || []) {
    if (!idRe.test(n.id || '') || ids.has(n.id)) err(rel, `intel id "${n.id}" bad or duplicate`);
    ids.add(n.id);
    if (!cfg.intelSources.includes(n.source)) err(rel, `intel "${n.id}" unknown source "${n.source}"`);
    checkText(rel, `intel.${n.id}`, n.text, L.intelChars);
    if (n.source === 'field') {
      if (!n.item || !(n.item in (l.itemNotes || {}) || optIds.includes(n.item))) {
        err(rel, `intel "${n.id}" field source needs item in itemNotes or optionalText`);
      }
    } else if (n.item) err(rel, `intel "${n.id}" item only allowed for field source`);
  }
  if (!ids.size) err(rel, 'contract.intel needs at least one note');
}

function checkLedger(rel, g) {
  if (!Number.isInteger(g.remitted) || g.remitted <= 0) err(rel, 'ledger.remitted must be a positive integer');
  if (g.tally !== undefined) {
    const t = /^[a-z0-9]+(\.[A-Za-z0-9]+)+$/.test(g.tally) ? g.tally.split('.').reduce((o, k) => (o ? o[k] : undefined), strings) : g.tally;
    checkText(rel, 'ledger.tally', t, cfg.limits.intelChars);
  }
  if (g.tallyAllOptional !== undefined) checkText(rel, 'ledger.tallyAllOptional', g.tallyAllOptional, cfg.limits.intelChars);
}

function finish() {
  warnings.forEach((w) => console.warn(`warn  ${w}`));
  errors.forEach((e) => console.error(`error ${e}`));
  console.log(`${errors.length} errors, ${warnings.length} warnings`);
  process.exit(errors.length ? 1 : 0);
}
