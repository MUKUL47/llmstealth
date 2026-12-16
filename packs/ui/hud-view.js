import { t, h, icon, Panel, ListRow, GadgetSlot, Prompt, Toast } from './ui.js';
import { drawMap } from './map-placeholder.js';

const PIPS = { unseen: 0, suspicious: 2, alert: 3 }; // count alongside icon + label: three redundant cues

export function renderHud(root, d) {
  const { hud, gadgets } = d;
  const st = hud.detection.states.find(s => s.id === hud.detection.current);
  const stateGlyph = { done: 'check', active: 'circle', locked: 'lock' };

  root.replaceChildren(
    h('div', { class: 'stage' }, h('canvas', { id: 'map' }),
      h('div', { class: 'hud' },
        Panel({ title: t('hud.objectives'), cls: 'hud-obj' },
          h('ul', { class: 'rows' }, hud.objectives.map(o => ListRow({
            icon: stateGlyph[o.state], title: t(o.nameKey), state: o.state,
            trailing: o.optional && h('span', { class: 'tag' }, t('hud.optional')) })))),
        h('div', { class: 'hud-det' },
          h('div', { class: 'det', 'data-state': st.id, role: 'status' }, icon(st.icon), h('span', {}, t(st.labelKey)),
            h('span', { class: 'det-pips', 'aria-hidden': 'true' }, [0, 1, 2].map(i => h('i', { class: i < PIPS[st.id] ? 'on' : '' })))),
          h('div', { class: 'hud-meta' },
            h('span', {}, t('hud.floor', { n: hud.level.floor })), h('span', {}, hud.level.time))),
        h('div', { class: 'hud-toasts' }, hud.toasts.map(Toast)),
        h('div', { class: 'hud-prompt' }, Prompt(hud.prompt)),
        h('div', { class: 'hud-gadgets', role: 'group', 'aria-label': t('hud.gadgets') }, gadgets.map(GadgetSlot)))));
  const draw = () => drawMap(root.querySelector('#map'));
  draw(); addEventListener('resize', draw);
}
