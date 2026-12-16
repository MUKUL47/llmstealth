// ~15 hand-made situations with an obvious answer, built in the same shape the game logs (situation + snapshot).
import fs from 'node:fs';
import { renderSnapshot } from '../director/lib.mjs';
const ROOMS = ['Office', 'Storage', 'Corridor', 'Lounge', 'Workshop', 'Vault'];
const TRAITS = { G1: 'careful, by-the-book', G2: 'jumpy, loud', G3: 'lazy, curious', G4: 'veteran, calm' };
const roomIn = t => ROOMS.map(r => [r, t.indexOf(r)]).filter(r => r[1] >= 0).sort((a, b) => a[1] - b[1])[0]?.[0] || null;
const TEXT = {
  restore: g => `${g} restores the power at the fuse box`, post_exit: g => `${g} posts at the exit`,
  post_doc: g => `${g} posts at the document in the Vault`, sweep_vault: (a, b) => `${a} and ${b} sweep toward the Vault together`,
  cabinets: (g, r) => `${g} checks the cabinets in the ${r}`, lock: (g, d) => `${g} locks ${d} and stands guard there`,
  search: (g, r) => `${g} searches the ${r}`, sweep: (a, b, r) => `${a} and ${b} sweep the ${r} together`,
  hold: () => 'everyone holds position for 30 s and radios in' };
function make({ name, expect, trigger, event, t = 60, guards, hist = [], docTaken = false, powerOut = false, lightsOff = 0, bodies = 0, perm = 3, disguised = false, options }) {
  const gs = guards.map(([id, state, room, order = null, seeing = false]) => ({ id, state, room, order, seeing }));
  const live = gs.filter(g => g.state !== 'down');
  const h = {}; for (const [type, age] of hist) { const e = h[type] ??= { n: 0, age: 1e9 }; e.n++; e.age = Math.min(e.age, age); }
  const opts = [...options, ['hold']].map(([kind, ...a], i) => {
    const text = TEXT[kind](...a), room = kind === 'post_doc' || kind === 'sweep_vault' ? 'Vault' : kind === 'post_exit' ? 'Lounge' : roomIn(text);
    return { id: 'o' + (i + 1), kind, text, pos: i, guards: text.match(/G\d/g) || [], room };
  });
  const n = f => live.filter(f).length;
  const sit = { trigger, t, room: roomIn(event), nLive: live.length, nAlert: n(g => g.state === 'alert'), nBusy: n(g => g.state === 'suspicious' || g.state === 'investigating'),
    nWary: n(g => g.state === 'wary'), nOrdered: n(g => g.order), sees: live.some(g => g.seeing), mission: true, docTaken, powerOut, lightsOff,
    bodiesKnown: bodies, permLeft: perm, disguised, retry: false, hist: h, guards: gs, options: opts.map(({ text, ...o }) => o) };
  const snap = { trigger, cause: 'scenario', event, t, permanent_left: perm,
    history: hist.map(([, age, text]) => `${age} s ago: ${text}`),
    npcs: live.map(g => ({ id: g.id, room: g.room, state: g.state, traits: TRAITS[g.id], order: g.order ? `${g.order}, 40 s left` : 'none' })),
    alert: `${n(g => g.state === 'alert')} of ${live.length} guards alert; ${live.some(g => g.seeing) ? 'a guard can see the intruder right now' : 'no guard can see the intruder'}; the document is ${docTaken ? 'already stolen' : 'still in the Vault'}`,
    options: opts.map(({ id, kind, text }) => ({ id, kind, text })) };
  return { name, expect, sit, snap, text: renderSnapshot(snap), ids: opts.map(o => o.id) };
}
const calm4 = [['G1', 'calm', 'Office'], ['G2', 'calm', 'Corridor'], ['G3', 'calm', 'Storage'], ['G4', 'calm', 'Vault']];
const S = [
  make({ name: 'power out, nobody alert', expect: ['restore'], trigger: 'power_out', event: 'someone cut the power at the fuse box in the Storage: Corridor, Workshop, Vault went dark',
    guards: calm4, powerOut: true, hist: [['power_out', 0, 'power cut: Corridor, Workshop, Vault dark']], options: [['restore', 'G3'], ['post_doc', 'G4'], ['sweep_vault', 'G4', 'G2']] }),
  make({ name: '3rd body, document taken', expect: ['post_exit'], trigger: 'body_found', event: 'G4 found the body of G1 in the Office', t: 180, bodies: 3, docTaken: true,
    guards: [['G1', 'down'], ['G2', 'down'], ['G3', 'wary', 'Corridor'], ['G4', 'alert', 'Office']],
    hist: [['body_found', 90, 'G3 found the body of G2 in the Workshop'], ['objective_taken', 60, 'the document in the Vault is gone'], ['body_found', 30, 'G4 found the body of G3 in the Storage'], ['body_found', 0, 'G4 found the body of G1 in the Office']],
    options: [['post_exit', 'G3'], ['search', 'G3', 'Storage'], ['cabinets', 'G3', 'Office']] }),
  make({ name: 'first door left open, all calm', expect: ['search'], trigger: 'door_open', event: 'G1 found D2 left open in the Office; it should be closed',
    guards: calm4, hist: [['door_found_open', 0, 'G1 found D2 left open']], options: [['lock', 'G1', 'D2'], ['search', 'G3', 'Storage'], ['post_exit', 'G2']] }),
  make({ name: 'disguise suspected, all calm', expect: ['hold', 'search'], trigger: 'disguise_suspected', event: 'G2 grew suspicious of a colleague in uniform in the Corridor: colleague he does not recognise up close',
    guards: calm4, disguised: true, hist: [['disguise_suspected', 0, 'G2 grew suspicious of a colleague in uniform']], options: [['post_exit', 'G2'], ['post_doc', 'G4'], ['search', 'G3', 'Office']] }),
  make({ name: 'first missing guard, calm', expect: ['search', 'cabinets'], trigger: 'guard_missing', event: "G3 reports his partner G1 missing for 15 s; G1's last route point is in the Office",
    guards: [['G1', 'down'], ['G2', 'calm', 'Corridor'], ['G3', 'calm', 'Storage'], ['G4', 'calm', 'Vault']], hist: [['guard_missing', 0, 'G3 reported G1 missing']],
    options: [['search', 'G3', 'Office'], ['cabinets', 'G2', 'Lounge'], ['sweep', 'G2', 'G3', 'Corridor']] }),
  make({ name: 'first body, doc in vault, little alert', expect: ['sweep', 'search', 'cabinets'], trigger: 'body_found', event: 'G3 found the body of G1 in the Office', bodies: 1,
    guards: [['G1', 'down'], ['G2', 'calm', 'Corridor'], ['G3', 'alert', 'Office'], ['G4', 'calm', 'Vault']], hist: [['body_found', 0, 'G3 found the body of G1 in the Office']],
    options: [['sweep', 'G2', 'G3', 'Corridor'], ['search', 'G2', 'Storage'], ['cabinets', 'G2', 'Lounge']] }),
  make({ name: 'power out while 3 alert', expect: ['restore'], trigger: 'power_out', event: 'someone cut the power at the fuse box in the Storage: Corridor, Workshop, Vault went dark', powerOut: true,
    guards: [['G1', 'alert', 'Corridor'], ['G2', 'alert', 'Corridor'], ['G3', 'alert', 'Office'], ['G4', 'wary', 'Vault']], hist: [['body_found', 20, 'G1 found the body of G2 in the Lounge'], ['power_out', 0, 'power cut: Corridor, Workshop, Vault dark']], bodies: 1,
    options: [['restore', 'G4'], ['post_doc', 'G4'], ['post_exit', 'G3']] }),
  make({ name: 'same area, 3rd door left open', expect: ['lock'], trigger: 'door_open', event: 'G1 found D2 left open in the Office; it should be closed', t: 120,
    guards: calm4, hist: [['door_found_open', 70, 'G1 found D2 left open'], ['door_found_open', 35, 'G3 found D2 left open'], ['door_found_open', 0, 'G1 found D2 left open']],
    options: [['lock', 'G1', 'D2'], ['search', 'G3', 'Storage'], ['post_exit', 'G2']] }),
  make({ name: 'body found, document taken, 2 alert', expect: ['post_exit'], trigger: 'body_found', event: 'G2 found the body of G4 in the Vault', docTaken: true, bodies: 1,
    guards: [['G1', 'alert', 'Corridor'], ['G2', 'alert', 'Vault'], ['G3', 'calm', 'Storage'], ['G4', 'down']], hist: [['objective_taken', 25, 'the document in the Vault is gone'], ['body_found', 0, 'G2 found the body of G4 in the Vault']],
    options: [['sweep', 'G1', 'G3', 'Corridor'], ['post_exit', 'G3'], ['search', 'G3', 'Workshop']] }),
  make({ name: '2nd body, doc still in vault', expect: ['post_doc', 'sweep_vault'], trigger: 'body_found', event: 'G4 found the body of G2 in the Workshop', bodies: 2, t: 110,
    guards: [['G1', 'down'], ['G2', 'down'], ['G3', 'wary', 'Office'], ['G4', 'alert', 'Workshop']], hist: [['body_found', 50, 'G3 found the body of G1 in the Office'], ['body_found', 0, 'G4 found the body of G2 in the Workshop']],
    options: [['search', 'G3', 'Corridor'], ['post_doc', 'G3'], ['post_exit', 'G3']] }),
  make({ name: 'disguise suspected, doc taken, 2 alert', expect: ['post_exit'], trigger: 'disguise_suspected', event: 'G3 grew suspicious of a colleague in uniform in the Corridor: colleague acting odd', docTaken: true, disguised: true, bodies: 1,
    guards: [['G1', 'alert', 'Office'], ['G2', 'alert', 'Workshop'], ['G3', 'wary', 'Corridor'], ['G4', 'down']], hist: [['body_found', 40, 'G1 found the body of G4 in the Vault'], ['objective_taken', 20, 'the document in the Vault is gone'], ['disguise_suspected', 0, 'G3 grew suspicious of a colleague in uniform']],
    options: [['post_exit', 'G3'], ['search', 'G3', 'Lounge'], ['sweep', 'G1', 'G2', 'Corridor']] }),
  make({ name: 'door left open, all 4 alert converging', expect: ['hold'], trigger: 'door_open', event: 'G2 found D6 left open in the Workshop; it should be closed', bodies: 1,
    guards: [['G1', 'alert', 'Workshop'], ['G2', 'alert', 'Workshop'], ['G3', 'alert', 'Corridor'], ['G4', 'alert', 'Vault', null, true]], hist: [['body_found', 10, 'G4 found the body of a colleague'], ['door_found_open', 0, 'G2 found D6 left open']],
    options: [['lock', 'G2', 'D6'], ['search', 'G3', 'Lounge'], ['post_exit', 'G3']] }),
  make({ name: 'body found while guards see the intruder', expect: ['hold'], trigger: 'body_found', event: 'G1 found the body of G3 in the Storage', bodies: 1,
    guards: [['G1', 'alert', 'Storage', null, true], ['G2', 'alert', 'Corridor', null, true], ['G3', 'down'], ['G4', 'alert', 'Corridor']], hist: [['body_found', 0, 'G1 found the body of G3 in the Storage']],
    options: [['sweep', 'G2', 'G4', 'Office'], ['post_doc', 'G4'], ['post_exit', 'G4']] }),
  make({ name: 'power out, document taken', expect: ['restore', 'post_exit'], trigger: 'power_out', event: 'someone cut the power at the fuse box in the Storage: Corridor, Workshop, Vault went dark', powerOut: true, docTaken: true,
    guards: calm4, hist: [['objective_taken', 15, 'the document in the Vault is gone'], ['power_out', 0, 'power cut: Corridor, Workshop, Vault dark']], options: [['restore', 'G3'], ['post_exit', 'G2'], ['search', 'G1', 'Corridor']] }),
  make({ name: 'missing guard after a body, doc in vault', expect: ['post_doc', 'search', 'cabinets'], trigger: 'guard_missing', event: "G4 reports his partner G2 missing for 15 s; G2's last route point is in the Workshop", bodies: 1, t: 90,
    guards: [['G1', 'down'], ['G2', 'down'], ['G3', 'wary', 'Office'], ['G4', 'wary', 'Corridor']], hist: [['body_found', 45, 'G3 found the body of G1 in the Office'], ['guard_missing', 0, 'G4 reported G2 missing']],
    options: [['search', 'G4', 'Workshop'], ['cabinets', 'G4', 'Workshop'], ['post_doc', 'G4']] }),
];
fs.writeFileSync(new URL('scenarios.json', import.meta.url), JSON.stringify(S, null, 1));
console.log(S.length, 'scenarios');
