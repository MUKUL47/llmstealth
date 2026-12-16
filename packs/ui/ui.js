// Shared UI kit: data loading, strings, input glyphs, components, focus navigation.
// Screens only call these; they never hard-code text or key names.

const D = {};
export async function loadData(names) {
  await Promise.all(names.map(async n => {
    D[n] = await (await fetch(`data/${n === 'strings' ? 'strings.en' : n}.json`)).json();
  }));
  return D;
}

export function t(key, params = {}) {
  const raw = D.strings?.[key];
  if (raw === undefined) return `⟦${key}⟧`; // visible miss, so untranslated keys show in review
  return raw.replace(/\{(\w+)\}/g, (_, k) => {
    // a param may be given as `<name>Key` to be translated itself
    if (params[k + 'Key'] !== undefined) return t(params[k + 'Key']);
    return params[k] === undefined ? `{${k}}` : params[k];
  });
}

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
  return el;
}

// ---- icons (24px grid, stroke only, inherit currentColor). Shape carries meaning, never colour alone.
const P = {
  'eye-off': 'M3 3l18 18M10.6 6.2A9.7 9.7 0 0 1 12 6c5 0 8.5 4 9.5 6a14 14 0 0 1-2.6 3.3M6.5 7.6A14 14 0 0 0 2.5 12c1 2 4.5 6 9.5 6 1.5 0 2.8-.4 4-.9M9.9 9.9a3 3 0 0 0 4.2 4.2',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17v.01',
  alert: 'M12 3l10 18H2L12 3zM12 10v5M12 18v.01',
  check: 'M4 12.5l5 5L20 6.5',
  cross: 'M6 6l12 12M18 6L6 18',
  circle: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  waves: 'M3 9c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0',
  key: 'M8 15a4 4 0 1 1 3.9-4.9H21v3h-2v2h-3v-2h-4.1A4 4 0 0 1 8 15z',
  dart: 'M3 21l9-9M12 12l6-8 2 2-8 6zM5 15l4 4',
  plus: 'M12 5v14M5 12h14',
  play: 'M7 4l13 8-13 8z',
  restart: 'M4 12a8 8 0 1 0 3-6.2M4 4v5h5',
  kit: 'M4 8h16v12H4zM9 8V5h6v3M12 12v4M10 14h4',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .5-1.5-1.5L17 5l-3-1-1 2h-2L10 4 7 5l.5 2L6 8.5 4 8l-1 3 2 1v2l-2 1 1 3 2-.5L7.5 19 7 21l3 1 1-2h2l1 2 3-1-.5-2 1.5-1.5 2 .5 1-3-2-1z',
  pad: 'M7 8h10a4 4 0 0 1 4 4v1a3 3 0 0 1-5.5 1.6L15 14H9l-.5.6A3 3 0 0 1 3 13v-1a4 4 0 0 1 4-4zM8 10.5v2M7 11.5h2',
  exit: 'M10 4H4v16h6M14 8l4 4-4 4M18 12H9',
  ghost: 'M5 21V11a7 7 0 0 1 14 0v10l-3-2-2 2-2-2-2 2-2-2zM9.5 11v.01M14.5 11v.01',
  heart: 'M12 20s-8-4.8-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6.200-8 11-8 11z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4',
  star: 'M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z'
};
export function icon(name, cls = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', `icon ${cls}`.trim());
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(s.namespaceURI, 'path');
  p.setAttribute('d', P[name] || P.circle);
  s.append(p);
  return s;
}

// ---- input prompts: both glyphs are in the DOM, CSS shows the one matching <html data-input>.
export function glyph(action) {
  const m = D['input-map']?.[action];
  if (!m) return h('span', { class: 'glyph' }, '?');
  return h('span', { class: 'glyph-pair', 'data-action': action },
    h('kbd', { class: 'glyph glyph-kbd' }, m.kbd),
    h('span', { class: 'glyph glyph-pad' }, m.pad));
}

export function watchInputDevice(root = document.documentElement) {
  const q = new URLSearchParams(location.search).get('input');
  root.dataset.input = q === 'pad' ? 'pad' : 'kbd';
  if (q) return; // fixed for screenshots
  addEventListener('keydown', () => root.dataset.input = 'kbd', true);
  addEventListener('mousemove', () => root.dataset.input = 'kbd', true);
  addEventListener('gamepadconnected', () => root.dataset.input = 'pad');
}

// ---- components
export const Button = ({ label, icon: ic, primary, disabled, onActivate, id }) =>
  h('button', { class: `btn${primary ? ' btn-primary' : ''}`, type: 'button', 'data-focusable': true, id,
    'aria-disabled': disabled ? 'true' : false, on: { click: e => disabled ? e.preventDefault() : onActivate?.() } },
    ic && icon(ic), h('span', { class: 'btn-label' }, label));

export const Panel = ({ title, cls = '' }, ...kids) =>
  h('section', { class: `panel ${cls}`.trim() }, title && h('h2', { class: 'panel-title' }, title), ...kids);

export const ListRow = ({ icon: ic, title, sub, trailing, state, cls = '' }) =>
  h('li', { class: `row ${cls}`.trim(), 'data-state': state },
    ic && h('span', { class: 'row-icon' }, icon(ic)),
    h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, title), sub && h('span', { class: 'row-sub' }, sub)),
    trailing && h('span', { class: 'row-trail' }, trailing));

// Filled star has a solid fill, empty is outline only, plus a text label for screen readers.
export const StarRow = ({ earned, max = 3, size = '' }) =>
  h('span', { class: `stars ${size}`.trim(), role: 'img', 'aria-label': t('results.stars', { n: earned, max }) },
    Array.from({ length: max }, (_, i) => h('span', { class: `star${i < earned ? ' on' : ''}` }, icon('star'))));

export const GadgetSlot = g => {
  const empty = !g.id, out = !empty && g.charges === 0;
  return h('div', { class: `slot${empty ? ' is-empty' : ''}${out ? ' is-out' : ''}`, 'data-gadget': g.id || 'none',
    role: 'group', 'aria-label': `${t(g.nameKey)}${empty ? '' : ', ' + t('hud.charges', { n: g.charges })}` },
    h('span', { class: 'slot-key' }, glyph(g.action)),
    icon(g.icon, 'slot-icon'),
    !empty && h('span', { class: 'slot-charges' },
      Array.from({ length: g.max }, (_, i) => h('i', { class: i < g.charges ? 'pip on' : 'pip' })),
      h('span', { class: 'slot-count' }, `${g.charges}/${g.max}`)));
};

export const Prompt = ({ action, labelKey }) =>
  h('div', { class: 'prompt', role: 'status' }, glyph(action), h('span', {}, t(labelKey)));

export const Toast = ({ kind = 'info', icon: ic, textKey, params }) =>
  h('div', { class: `toast toast-${kind}`, role: 'status' }, icon(ic), h('span', {}, t(textKey, params)));

// ---- focus navigation: arrow keys, gamepad d-pad/stick, geometric nearest.
export function focusNav(scope = document) {
  const items = () => [...scope.querySelectorAll('[data-focusable]')]; // aria-disabled items stay focusable so the player can read why
  const move = dir => {
    const all = items(), cur = document.activeElement;
    if (!all.includes(cur)) return all[0]?.focus();
    const c = cur.getBoundingClientRect(), cx = c.x + c.width / 2, cy = c.y + c.height / 2;
    let best, bd = Infinity;
    for (const el of all) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect(), dx = r.x + r.width / 2 - cx, dy = r.y + r.height / 2 - cy;
      const along = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx;
      const across = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
      if (along <= 1) continue;
      const d = along + across * 2; // penalise sideways drift
      if (d < bd) { bd = d; best = el; }
    }
    best?.focus();
  };
  addEventListener('keydown', e => {
    const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
    if (dir) { e.preventDefault(); move(dir); }
  });
  // Gamepad: edge-triggered so holding a direction does not skip rows.
  const prev = {};
  const poll = () => {
    const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
    if (pad) {
      const b = i => pad.buttons[i]?.pressed;
      const st = { up: b(12) || pad.axes[1] < -.6, down: b(13) || pad.axes[1] > .6,
        left: b(14) || pad.axes[0] < -.6, right: b(15) || pad.axes[0] > .6, a: b(0), b: b(1) };
      for (const k of Object.keys(st)) if (st[k] && !prev[k]) {
        if (k === 'a') document.activeElement?.click?.();
        else if (k === 'b') dispatchEvent(new CustomEvent('ui:back'));
        else move(k);
      }
      Object.assign(prev, st);
    }
    requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);
  (items()[0])?.focus({ preventScroll: true });
}

// UI never mutates the game: it emits a command; the host (or this stub) forwards it.
export function sendCommand(command, arg) {
  const detail = { type: command, arg };
  dispatchEvent(new CustomEvent('ui:command', { detail }));
  console.info('[ui command]', detail);
}
