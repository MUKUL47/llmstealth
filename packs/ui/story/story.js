(() => {
const S = window.STORY, F = window.FLOOR4;
const T = 32; // px per tile in the scene stills (art tokens: 64 at 1x; half here so the floor fits the page)
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const tok = s => s.replace(/\{(\w+)\}/g, (m, k) => S.tokens[k] ?? m);
const money = n => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const draft = o => (o && o.draft ? '<span class="draft">draft</span>' : "");
const hlText = (text, part, delay = 0) => {
  const i = text.indexOf(part);
  if (i < 0) return esc(text);
  return esc(text.slice(0, i)) + `<span class="hl" style="animation-delay:${delay}s">${esc(part)}</span>` + esc(text.slice(i + part.length));
};

const I = {
  office: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v18"/><path d="M8.5 5l9.5 12H8.5"/><circle cx="8" cy="2.6" r="1.3"/><path d="M4 21h15"/></svg>',
  lantern: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4.5h6"/><path d="M12 2v2.5"/><rect x="7" y="6.5" width="10" height="12.5" rx="3"/><path d="M12 10c1.6 1.6 1.6 3.4 0 5-1.6-1.6-1.6-3.4 0-5z"/><path d="M8.5 21.5h7"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
  cross: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  circle: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="7"/></svg>',
  card: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9h6M7 13h10M7 16h5"/></svg>',
  chip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="1.5"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h7"/></svg>',
  star: on => `<svg viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill="${on ? "#f3c653" : "none"}" stroke="${on ? "#f3c653" : "#a1adc2"}" stroke-width="1.6" stroke-linejoin="round"/></svg>`
};
const stars = n => "★".repeat(n);

/* ---------- map still (SVG, tile units) from FLOOR4 and art tokens ---------- */
const ROOM = { office: "#1f1d1a", corridor: "#171e27", server: "#18212a", lounge: "#211b22", storage: "#1c1d20", stairwell: "#1b1e24" };
const LIGHT = { office: "#d9a45f", corridor: "#5fa8c4", server: "#5f8fd9", lounge: "#c46f9a", storage: "#a89f8a", stairwell: "#8a96a8" };
const R = (x, y, w, h, f, s = "none", rx = 0.04, sw = 0.035) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`;
const C = (x, y, r, f, s = "none", sw = 0.035) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`;
const roomAt = (x, y) => F.rooms.find(r => x >= r[3] && x < r[3] + r[5] && y >= r[4] && y < r[4] + r[6]);

function prop([a, x, y, rot = 0]) {
  const vert = rot === 90 || rot === 270;
  switch (a) {
    case "desk.basic": case "desk.monitor": {
      const w = vert ? 1 : 2, h = vert ? 2 : 1;
      let s = R(x + .04, y + .04, w - .08, h - .08, "#4d3b2c", "#9a7656");
      s += R(x + (vert ? .45 : 1.2), y + (vert ? 1.2 : .35), .38, .42, "#cbc4ad", "none", .02, 0);
      if (a === "desk.monitor") s += vert ? R(x + .14, y + .5, .18, .9, "#2f3237", "#9a9fa7") : R(x + .5, y + (rot === 180 ? .68 : .14), .9, .18, "#2f3237", "#9a9fa7");
      return s;
    }
    case "partition": return R(x, y - .06, 2, .12, "#2c4f4a", "#74a097", .03);
    case "chair": return R(x + .24, y + .24, .52, .52, "#3d6660", "#74a097", .12);
    case "bin": return C(x + .5, y + .5, .19, "#2a3442", "#7d8ea6");
    case "printer": return R(x + .1, y + .15, .8, .62, "#8a8c86", "#c4c6bd", .06) + R(x + .22, y + .3, .56, .1, "#2f3237");
    case "plant": return C(x + .5, y + .5, .22, "#5a3d33", "#8e6352") + C(x + .5, y + .5, .3, "#44633a", "#7fa064") + C(x + .42, y + .44, .12, "#58603a");
    case "shelf": {
      let s = vert ? R(x + .16, y + .04, .68, 1.92, "#2a3442", "#7d8ea6") : R(x + .04, y + .16, 1.92, .68, "#2a3442", "#7d8ea6");
      for (let i = 0; i < 3; i++) s += vert ? R(x + .26, y + .14 + i * .6, .48, .5, "#6a5a40", "#a38d62", .03) : R(x + .14 + i * .6, y + .26, .5, .48, "#6a5a40", "#a38d62", .03);
      return s;
    }
    case "cooler": return R(x + .2, y + .2, .6, .6, "#8a8c86", "#c4c6bd", .08) + C(x + .5, y + .5, .19, "#3b5866", "#86aab8");
    case "sofa": {
      const back = rot === 180 ? y + .68 : y + .12;
      return R(x + .04, y + .12, 1.92, .76, "#2c4f4a", "#74a097", .14) + R(x + .1, back, 1.8, .2, "#3d6660") + R(x + .5, y + .36, .45, .3, "#3d6660", "none", .06) + R(x + 1.05, y + .36, .45, .3, "#3d6660", "none", .06);
    }
    case "table": return R(x + .08, y + .1, 1.84, .8, "#4d3b2c", "#9a7656", .32) + C(x + .6, y + .5, .1, "#3b5866", "#86aab8");
    case "crate": return R(x + .12, y + .12, .76, .76, "#6a5a40", "#a38d62", .03) + `<path d="M${x + .12} ${y + .12}l.76 .76M${x + .88} ${y + .12}l-.76 .76" stroke="#a38d62" stroke-width=".02"/>`;
    case "rack": {
      let s = R(x + .1, y + .06, .8, .88, "#1c232d", "#7d8ea6");
      for (let i = 0; i < 3; i++) s += C(x + .72, y + .26 + i * .22, .04, "#5fc4d6");
      return s;
    }
    case "cabinet": return `<g filter="url(#glow)">${R(x + .2, y + .06, .6, .88, "#2a3442", "#8fb4d9", .04, .04)}</g>`;
    case "terminal": return R(x + .12, y + .2, .76, .6, "#2a3442", "#7d8ea6") + `<g filter="url(#glow)">${R(x + .2, y + .28, .6, .3, "#10242b", "#5fc4d6", .02, .04)}</g>`;
    case "stairs": {
      let s = R(x - .5, y + .1, 2.3, 2.8, "#1b2420", "#9db35c", .04, .05);
      for (let i = 1; i < 7; i++) s += `<line x1="${x - .4}" x2="${x + 1.7}" y1="${y + .1 + i * .4}" y2="${y + .1 + i * .4}" stroke="#9db35c" stroke-width=".02" opacity=".6"/>`;
      return s;
    }
  }
  return "";
}

function charM(x, y, deg, col, r) {
  const cx = x + .5, cy = y + .5, a = deg * Math.PI / 180;
  return `<g filter="url(#glow)">${C(cx, cy, r, "#10141b", col, .065)}<line x1="${cx + Math.cos(a) * r * .4}" y1="${cy + Math.sin(a) * r * .4}" x2="${cx + Math.cos(a) * (r + .2)}" y2="${cy + Math.sin(a) * (r + .2)}" stroke="${col}" stroke-width=".07" stroke-linecap="round"/></g>`;
}
let coneN = 0;
function cone(x, y, deg, range = 5, half = 30) {
  const id = "cg" + (coneN++), cx = x + .5, cy = y + .5;
  const p = d => [cx + Math.cos(d * Math.PI / 180) * range, cy + Math.sin(d * Math.PI / 180) * range];
  const [x1, y1] = p(deg - half), [x2, y2] = p(deg + half);
  return `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${range}"><stop offset="0" stop-color="#e0a24a" stop-opacity="0"/><stop offset=".14" stop-color="#e0a24a" stop-opacity=".26"/><stop offset=".5" stop-color="#e0a24a" stop-opacity=".22"/><stop offset="1" stop-color="#e0a24a" stop-opacity="0"/></radialGradient><path d="M${cx} ${cy}L${x1} ${y1}A${range} ${range} 0 0 1 ${x2} ${y2}Z" fill="url(#${id})" filter="url(#soft)"/>`;
}
const pickupGlow = (x, y, w, h, col = "#d9b45f", ping = false) =>
  `${C(x + w / 2, y + h / 2, .36, col, "none")}`.replace("<circle", '<circle opacity=".18"') +
  `<g filter="url(#glow)">${R(x, y, w, h, col, "#f3e0a8", .04, .03)}</g>` +
  (ping ? `<circle cx="${x + w / 2}" cy="${y + h / 2}" r=".3" fill="none" stroke="${col}" stroke-width=".04" style="animation:ping 1.6s ease-out infinite"/>` : "");

function mapSVG(o = {}) {
  let s = `<svg class="map" viewBox="0 0 ${F.w} ${F.h}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">`;
  s += `<defs><pattern id="grid${o.k || ""}" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M1 0H0V1" fill="none" stroke="#1a202b" stroke-width=".03"/></pattern>`;
  for (const k in LIGHT) s += `<radialGradient id="lp-${k}${o.k || ""}"><stop offset="0" stop-color="${LIGHT[k]}" stop-opacity=".2"/><stop offset="1" stop-color="${LIGHT[k]}" stop-opacity="0"/></radialGradient>`;
  s += `</defs><rect width="${F.w}" height="${F.h}" fill="#141922"/>`;
  for (const r of F.rooms) s += R(r[3], r[4], r[5], r[6], ROOM[r[2]], "none", 0, 0);
  s += `<rect width="${F.w}" height="${F.h}" fill="url(#grid${o.k || ""})"/>`;
  if (!o.bare) {
    for (const [lx, ly] of F.lamps) {
      const r = roomAt(lx, ly); if (!r || (!r[7] && !o.allLit)) continue;
      s += C(lx + .5, ly + .5, 3.2, `url(#lp-${r[2]}${o.k || ""})`);
    }
    for (const p of F.props) s += prop(p);
  }
  const mgr = F.rooms[1];
  if (!o.bare && !o.allLit) s += R(mgr[3], mgr[4], mgr[5], mgr[6], "#05070a", "none", 0, 0).replace("<rect", '<rect opacity=".42"');
  // walls: all rims first, then all cores, so joins have no seams (STYLE.md structure.edge)
  const band = (e, grow, f) => {
    const [x, y, len, ax] = e, t = .125 + grow * 2, ex = .0625 + grow;
    return ax === "h" ? R(x - ex, y - t / 2, len + ex * 2, t, f, "none", 0, 0) : R(x - t / 2, y - ex, t, len + ex * 2, f, "none", 0, 0);
  };
  for (const e of F.edges) s += band(e, .01, "#5a6374");
  for (const e of F.edges) s += band(e, -.02, "#a9b1be");
  if (!o.bare) for (const [x, y, rot, id, open, locked] of F.doors) {
    const h = rot === 0 || rot === 180;
    if (open) s += h ? `<line x1="${x + .03}" y1="${y}" x2="${x + .03}" y2="${y + .9}" stroke="#8a7a5f" stroke-width=".08"/><path d="M${x + .95} ${y}A.92 .92 0 0 1 ${x + .03} ${y + .92}" fill="none" stroke="#8a7a5f" stroke-width=".02" stroke-dasharray=".08 .08" opacity=".45"/>`
      : `<line x1="${x}" y1="${y + .03}" x2="${x + .9}" y2="${y + .03}" stroke="#8a7a5f" stroke-width=".08"/>`;
    else s += h ? R(x + .02, y - .0625, .96, .125, "#3a3226", locked && !o.unlocked ? "#d9677a" : "#9a8a6a", .02, .035) : R(x - .0625, y + .02, .125, .96, "#3a3226", locked ? "#d9677a" : "#9a8a6a", .02, .035);
  }
  if (!o.bare) for (const r of F.rooms) {
    const label = o.relabel && o.relabel[r[0]] || r[1];
    s += `<text x="${r[3] + .28}" y="${r[4] + .66}" font-size=".46" font-weight="700" letter-spacing=".04" fill="#9aa5b8" font-family="Inter, Segoe UI, DejaVu Sans, sans-serif">${esc(label.toUpperCase())}</text>`;
  }
  for (const it of o.items || []) {
    if (it.k === "note") s += `<g filter="url(#glow)">${R(it.x + .36, it.y + .36, .28, .28, "none", "#d9b45f", .03, .05)}</g>`;
    else s += pickupGlow(it.x + .3, it.y + .34, it.w || .42, it.h || .3, it.c, it.ping);
  }
  for (const g of o.guards || []) s += cone(g.x, g.y, g.deg);
  for (const g of o.guards || []) s += charM(g.x, g.y, g.deg, "#d9677a", .27);
  for (const c of o.civs || []) s += charM(c.x, c.y, c.deg, "#a99be0", .27);
  if (o.player) s += charM(o.player[0], o.player[1], o.player[2], "#6fcf7a", .32);
  return s + "</svg>";
}
// exits counted after "Count the exits." sit above the dimmed still, so they get their own undimmed layer
function exitsSVG(delay) {
  const ex = [[17.5, 11, "1"], [15, 13.5, "2"], [14, 2.5, "3"]];
  return `<svg class="map" viewBox="0 0 ${F.w} ${F.h}" xmlns="http://www.w3.org/2000/svg">` + ex.map(([x, y, n], i) =>
    `<g style="animation:fadeIn .4s ${delay + i * .45}s both"><circle cx="${x}" cy="${y}" r=".5" fill="rgba(10,13,19,.8)" stroke="#9db35c" stroke-width=".07"/><text x="${x}" y="${y + .19}" text-anchor="middle" font-size=".55" font-weight="700" fill="#c9dd8a" font-family="DejaVu Sans Mono, monospace">${n}</text><circle cx="${x}" cy="${y}" r=".5" fill="none" stroke="#9db35c" stroke-width=".05" style="animation:ping 1.4s ${delay + i * .45}s ease-out 2"/></g>`).join("") + "</svg>";
}

const H4_ITEMS = [
  { x: 7, y: 1 - .02, c: "#d9b45f", w: .4, h: .28 },
  { x: 20, y: 2, w: .45, h: .34 },
  { k: "note", x: 0, y: 5 }, { k: "note", x: 20, y: 3 }, { k: "note", x: 11, y: 13 }, { k: "note", x: 16, y: 10 },
  { x: 19.95, y: 9.7, c: "#5fc4d6", w: .4, h: .25 }
];
const H4_GUARDS = [{ x: 5, y: 10, deg: 0 }, { x: 13, y: 4, deg: 180 }];
const H4_CIVS = [{ x: 7, y: 12, deg: 270 }];

/* ---------- shared bits ---------- */
const objHUD = (c, done = [], extra = {}) => `<div class="hud-obj"><h5>${c.ref} · ${esc(c.title.toUpperCase())}</h5>` + c.objectives.map((o, i) =>
  `<div class="o ${done.includes(i) ? "done" : ""}"><span class="ic">${done.includes(i) ? I.check : I.circle}</span><span>${esc(extra[i] || o.text)}${o.optional ? '<span class="tag">optional</span>' : ""}</span></div>`).join("") + "</div>";
const who = (name = "Lantern") => `<span class="who">${I.lantern}${name}</span>`;

/* ---------- screens ---------- */
function titleCard() {
  const ch = S.chapter;
  const rows = ch.contracts.map(c => `<div class="row"><b>${c.ref}</b> ${esc(c.title)}<span class="lead"></span>${c.note || "chapter 1"}</div>`).join("");
  return `<div class="title-card"><div class="bgmap">${mapSVG({ bare: true, k: "t" })}</div><div class="light"></div>
  <div class="inner a"><div class="eyebrow">Ghost Ledger · Chapter ${ch.n}</div><h1>${esc(ch.title)}</h1><div class="rule"></div>
  <p class="task">${esc(ch.task)}</p></div>
  <div class="toc a" style="animation-delay:.6s"><div class="eyebrow">Contracts</div>${rows}</div></div>`;
}

function coatSVG() {
  return `<svg class="prop" viewBox="0 0 320 440" aria-label="A coat on a hanger">
  <rect x="0" y="14" width="320" height="8" rx="4" fill="#586479"/>
  <path d="M160 70V44c0-14 22-14 22-2" fill="none" stroke="#9aa3b2" stroke-width="4" stroke-linecap="round"/>
  <path d="M160 70L58 112h204z" fill="none" stroke="#9aa3b2" stroke-width="4" stroke-linejoin="round"/>
  <path d="M68 108L160 74l92 34 20 46-8 274H56l-8-274z" fill="#2c3a4c" stroke="#7889a3" stroke-width="2"/>
  <path d="M160 78l-36 114 36 112 36-112z" fill="#3c4c62"/>
  <path d="M160 78l-36 114 18 6-6 40 24 66" fill="#232f3e" stroke="#7889a3" stroke-width="2"/>
  <path d="M160 78l36 114-18 6 6 40-24 66" fill="#232f3e" stroke="#7889a3" stroke-width="2"/>
  <circle cx="184" cy="330" r="5" fill="#7889a3"/><circle cx="184" cy="372" r="5" fill="#7889a3"/>
  <path d="M84 300h44M196 300h44" stroke="#7889a3" stroke-width="2"/>
  <path d="M146 210l14 -6 3 8" fill="none" stroke="#c4c6bd" stroke-width="2.5" stroke-linecap="round"/>
  <rect x="150" y="196" width="22" height="9" rx="2" fill="#e9e2cf" opacity=".9" style="animation:fadeIn .3s 1.2s reverse both"/>
  </svg>`;
}
function lockersHTML() {
  const one = (n, open) => `<div class="lk"><div class="lk-in">${open ? '<div class="env paper"></div>' : ""}</div>
    <div class="lk-door ${open ? "locker-door" : ""}"><span class="num">${n}</span><i></i><i></i><i></i></div></div>`;
  return `<div class="lockers">${one(100)}${one(101, true)}${one(102)}</div>`;
}
function drop(ref) {
  const c = S.contracts[ref], isTicket = c.drop.kind === "ticket";
  const front = isTicket
    ? `<div class="eyebrow" style="color:#4f4a40">Pressing &amp; repairs</div><div class="big-ref" style="margin:10px 0">No. 0100</div><div style="font:16px var(--font-type)">1 coat · ready</div><div class="perf"></div><div style="font:15px var(--font-type)">Keep this ticket.</div><span class="punch"></span>`
    : `<div class="eyebrow" style="color:#4f4a40">Envelope</div><div class="big-ref" style="margin:14px 0">T.</div><div style="font:16px var(--font-type)">By hand. Locker 101.</div>`;
  return `<div class="drop">${isTicket ? coatSVG() : lockersHTML()}
  <div class="ticket"><div class="ticket-in"><div class="flip">
    <div class="face paper">${front}</div>
    <div class="face back paper"><div style="display:flex;align-items:center;gap:10px;color:var(--ink)"><span class="ico" style="width:26px;height:26px">${I.office}</span><span class="eyebrow" style="color:var(--ink)">Halyard Office</span></div>
      <div class="big-ref" style="margin:20px 0 8px">${c.ref}</div><div style="font:18px var(--font-type)">${esc(c.title)}</div>
      <div style="font:15px var(--font-type);color:var(--ink-dim);margin-top:4px">Dossier card enclosed.</div>
      <span class="stamp" style="right:22px;bottom:24px;--r:-9deg;animation-delay:2.7s">Issued</span></div>
  </div></div></div>
  <p class="flavour a" style="animation-delay:.2s"><span class="eyebrow">The drop · ${c.ref}</span>${esc(c.drop.text)}${draft(c.drop)}</p></div>`;
}

function dossier(ref, reread) {
  const c = S.contracts[ref];
  const lines = [...c.dossier];
  const showBlank = c.reread.kind === "blankLine";
  const li = lines.map((l, i) => `<li data-line="${i}"><span class="n">${i + 1}.</span><span>${esc(l)}</span></li>`).join("") +
    (showBlank ? `<li class="blank" data-mark="omit"><span class="n" style="color:var(--ink-dim)">4.</span><span class="line"></span></li>` : "");
  const pay = `<table class="pay"><tr><td class="st">★</td><td>${esc(c.finish)}</td><td class="amt">${money(c.fee)}</td></tr>` +
    c.bonuses.map(b => `<tr><td class="st">${stars(b.star)}</td><td>${esc(b.text)}</td><td class="amt">+${money(b.amount)}</td></tr>`).join("") + "</table>";
  const clientMark = c.reread.kind === "client" ? ' data-mark="omit"' : "";
  return `<div class="desk"><div class="card paper" id="card">
    <div class="card-head">${'<span class="ico" style="width:28px;height:28px">' + I.office + "</span>"}<span class="org">Halyard Office · Contract</span><span class="ref">${c.ref}</span></div>
    <div style="padding-right:190px">
    <div class="fld"><span>Client</span><span><b>${esc(c.client.name)}</b><br><span${clientMark}>${esc(c.client.presentedAs)}</span></span></div>
    <div class="fld"><span>Job</span><span>${esc(c.title)} · ${esc(c.location)}</span></div>
    <div class="fld"><span>Summary</span><span data-anchor="summary">${esc(c.summary)}</span></div>
    <div class="fld"><span>Dossier</span><ul class="dl">${li}</ul></div>
    <div class="fld"><span>Fee</span>${pay}</div>
    <div class="fld" style="border:0"><span>Intel</span><span><span class="intel-slot" style="display:block">Field intel: found on site, added on completion.</span></span></div>
    </div>
    <span class="stamp" style="left:440px;top:64px;--r:-7deg;animation-delay:.5s">Issued</span>
    <div class="margin-note" style="left:560px;top:140px"><span class="hand">${esc(c.handler)}</span>
      <span class="sig" style="color:var(--lantern)"><span class="ico" style="width:20px;height:20px">${I.lantern}</span><span class="hand" style="font-size:20px">L.</span></span></div>
    <svg style="position:absolute;left:508px;top:140px;overflow:visible" width="60" height="40"><path d="M56 6 C 30 0, 14 10, 6 26" fill="none" stroke="#1f4f73" stroke-width="1.6" stroke-linecap="round"/><path d="M2 20 l4 7 6 -5" fill="none" stroke="#1f4f73" stroke-width="1.6" stroke-linecap="round"/></svg>
    <div id="reread-layer"></div>
  </div>
  <div class="side-hint">
    <div class="panel"><h4>${reread ? "Re-read" : "First read"}</h4>${reread
      ? "After the job the card comes back. Tally's pencil ticks what checked out and boxes what Lantern left out."
      : "The card as issued. Lantern's margin note is in ink. Lantern never lies; read what is missing."}</div>
    <div class="panel"><h4>Stars are money</h4>Each bonus line is a star condition, priced. Star 1 is the base fee.</div>
    <button class="nb" data-act="reread" style="width:100%">${reread ? "Back to first read" : "Re-read the card"} <span class="kbd">R</span></button>
  </div></div>`;
}
function dossierAfter(el, ref, reread) {
  if (!reread) return;
  const c = S.contracts[ref], card = el.querySelector("#card"), layer = el.querySelector("#reread-layer");
  const cr = card.getBoundingClientRect();
  // positions are measured, not hard-coded, because dossier lines wrap differently per contract
  let html = "";
  card.querySelectorAll("[data-line]").forEach(li => {
    const r = li.getBoundingClientRect();
    html += `<span class="pencil" style="position:absolute;left:${(r.left - cr.left) - 28}px;top:${r.top - cr.top}px;transform:rotate(-8deg)">✓</span>`;
  });
  const m = card.querySelector('[data-mark="omit"]'), r = m.getBoundingClientRect();
  const bx = r.left - cr.left - 6, by = r.top - cr.top - 4, bw = Math.max(r.width, 120) + 12, bh = r.height + 8;
  html += `<div class="pencil-box" style="left:${bx}px;top:${by}px;width:${bw}px;height:${bh}px"></div>`;
  const ny = by < 280 ? 300 : by - 6;
  html += `<div class="reread-note pencil" style="left:566px;top:${ny}px;width:180px">${esc(c.reread.pencil)}${draft(c.reread)}</div>`;
  html += `<svg style="position:absolute;left:0;top:0;overflow:visible;pointer-events:none" width="1" height="1"><path d="M${bx + bw + 2} ${by + bh / 2} Q ${bx + bw + 40} ${ny + 10}, 562 ${ny + 10}" fill="none" stroke="#45464a" stroke-width="1.6" filter="url(#rough)"/></svg>`;
  const slot = card.querySelector(".intel-slot");
  slot.innerHTML = `Field intel: ${esc(c.field)}`;
  slot.style.borderStyle = "solid";
  layer.innerHTML = html;
}

function briefing(ref) {
  const c = S.contracts[ref], h4 = ref === "HO-0100";
  const lines = c.briefing.map((l, i) => `<p class="${l === S.motif ? "motif" : ""}" style="animation-delay:${.4 + i * .75}s">${esc(tok(l))}</p>`).join("");
  const done = .4 + (c.briefing.length - 1) * .75 + .5;
  return `<div class="scene dimmed">${mapSVG(h4 ? { items: H4_ITEMS, guards: H4_GUARDS, civs: H4_CIVS, player: [1, 9, 0], k: "b" } : l1Map({ k: "b" }))}${exitsSVG(done)}
    <div class="briefing" style="left:20px;transform:translateY(-50%);width:500px"><div class="hdr"><span>${c.ref} · ${esc(c.title.toUpperCase())}</span><span>Briefing</span></div>${lines}
    <div class="foot">${who()}<span><span class="kbd">Space</span> begin</span></div></div></div>`;
}
const L1_CHIPS = [[9, 2], [6, 6], [11, 6]];
function l1Map(extra = {}) {
  return mapSVG(Object.assign({
    relabel: { manager: "Records (placeholder)" },
    items: [{ x: 3.6, y: .8, w: .4, h: .28, ping: true }, { x: 20, y: 2, w: .38, h: .26, c: "#5fc4d6" }, ...L1_CHIPS.map(([x, y]) => ({ x: x + .02, y: y + .02, w: .24, h: .24 }))],
    player: [1, 9, 0], allLit: true
  }, extra));
}

function pickupStub() {
  const c = S.contracts["HO-0100"];
  const rows = [447, 448, 449, 450].map((n, i) => `<div class="row"><span>${n}</span><span class="to">Tern Works</span><span class="amt"><span class="hl" style="animation-delay:${.9 + i * .2}s">4,800.00</span></span></div>`).join("") +
    `<div class="row blank"><span>451</span><span class="to">blank</span><span class="amt">blank</span></div>`;
  return `<div class="scene">${mapSVG({ items: H4_ITEMS, guards: H4_GUARDS, civs: H4_CIVS, player: [19, 2, 0], k: "p" })}${objHUD(c)}
    <div class="modal-dim"></div>
    <div class="stub paper"><h6>Cheque stubs · facilities, floor 4</h6>${rows}<div class="sigs" style="margin-top:8px">signed: G. Haskett, on every stub, the blank one too</div></div>
    <div class="readnote"><small class="dim" style="font:700 14px var(--font-ui);letter-spacing:.08em">ITEM · STUB BOOK</small>
      <p>${hlText(S.items.stubBook, "Every one 4,800.00.", .5)}</p>
      <p class="later"><small class="dim">On read</small><br>${hlText(S.items.stubBookLast, "signed and blank", 2)}</p></div>
  </div>`;
}
function terminal() {
  const c = S.contracts["HO-0100"];
  const parts = S.terminal.split(/(?<=\.) /);
  return `<div class="scene">${mapSVG({ items: H4_ITEMS, guards: H4_GUARDS, civs: H4_CIVS, player: [20, 9, 90], k: "q" })}
    <div class="modal-dim"></div>${objHUD(c, [2])}
    <div class="term"><div class="bar"><span>SRV-04 · NIGHTLY BACKUP</span><span>read only</span></div>
      ${parts.map((p, i) => `<div style="animation:fadeIn .2s ${.3 + i * .35}s both">${p.startsWith("Approved") ? hlText(p, p, 1.4) : esc(p)}</div>`).join("")}<span class="cur"></span></div>
    <div class="toast" style="animation-delay:1.9s"><small>${I.card} Intel added · ${c.ref}</small>${esc(c.field)}</div>
  </div>`;
}
function chatter() {
  const c = S.contracts["HO-0100"];
  const b = (x, y, name, text, cls, d, pos) => `<div class="bubble ${cls}" style="${pos || `left:${x * T + 16 - 26}px;bottom:${512 - y * T + 6}px`};animation-delay:${d}s"><span class="nm"><span class="pip"></span>${name} · calm</span>${esc(text)}</div>`;
  return `<div class="scene">${mapSVG({ items: H4_ITEMS, guards: H4_GUARDS, civs: H4_CIVS, player: [16, 9, 90], k: "c" })}${objHUD(c, [0])}
    ${b(5, 10, S.cast.brannock.name, S.cast.brannock.bark, "", .3)}
    ${b(13, 4, S.cast.kestle.name, S.cast.kestle.bark, "", 1.1)}
    ${b(7, 12, S.cast.noor.name, S.cast.noor.bark, "civ side", 1.9, `left:${7 * T + 44}px;top:${12 * T - 6}px`).replace("calm", "headphones")}
    <div class="radio" style="animation-delay:2.6s">${who()}<span class="wave"><i style="animation-delay:0s"></i><i style="animation-delay:.2s"></i><i style="animation-delay:.4s"></i><i style="animation-delay:.1s"></i></span><span>${esc(S.radio.stair.text)}${draft(S.radio.stair)}</span></div>
  </div>`;
}
function l1Moments() {
  const c = S.contracts["HO-0101"];
  return `<div class="scene">${l1Map({ player: [9, 3, 270], k: "m", items: [{ x: 3.6, y: .8, w: .4, h: .28 }, { x: 20, y: 2, w: .38, h: .26, c: "#5fc4d6" }, { x: 6.02, y: 6.02, w: .24, h: .24, ping: true }, { x: 11.02, y: 6.02, w: .24, h: .24 }] })}
    ${objHUD(c, [], { 2: "Find the hidden data chips (1/3)" })}
    <div class="pickup" style="left:${9 * T + 30}px;top:${3 * T + 50}px;animation-delay:.3s"><span class="ic">${I.chip}</span><span><small>Picked up · data chip 1/3</small>${esc(S.items.chip)}</span></div>
    <div class="pickup" style="left:${3 * T}px;top:${5 * T + 120}px;animation-delay:1.1s;opacity:.92"><span class="ic">${I.doc}</span><span><small>Read earlier · keycard</small>${hlText(S.items.keycardL1, "'R. Bell, Records'", 1.6)}</span></div>
    <div class="toast" style="animation-delay:.9s;top:auto;bottom:12px"><small>${I.card} Intel added · ${c.ref}</small>${esc(c.field)}</div>
  </div>`;
}

function debrief(ref, style) {
  const c = S.contracts[ref];
  const earned = b => !(b.kind === "ghost" && style !== "ghost");
  const paid = c.fee + c.bonuses.filter(earned).reduce((a, b) => a + b.amount, 0);
  const nStars = 1 + c.bonuses.filter(earned).length;
  const starRow = [1, 2, 3].map(i => I.star(i <= nStars)).join("");
  const srow = (ok, label, amt) => `<div class="srow ${ok ? "" : "off"}"><span class="${ok ? "ok" : "no"}">${ok ? I.check : I.cross}</span><span>${esc(label)}</span><span>${ok ? "earned" : "not earned"}</span></div>`;
  const li = (label, v, cls = "") => `<div class="li ${cls}"><span>${label}</span><span class="lead"></span><span class="v">${v}</span></div>`;
  return `<div class="debrief">
   <div class="dpanel a"><h3>Debrief · ${c.ref}</h3><div class="t">${esc(c.title)}</div>
     <div class="stars">${starRow}<span class="dim" style="margin-left:8px">${nStars} of 3 stars</span></div>
     ${c.objectives.map(o => `<div class="srow"><span class="ok">${I.check}</span><span>${esc(o.text)}</span><span class="dim">${o.optional ? "optional" : "done"}</span></div>`).join("")}
     <div style="border-top:1px solid var(--line);margin:8px 0"></div>
     ${srow(true, "★ " + c.finish)}${c.bonuses.map(b => srow(earned(b), stars(b.star) + " " + b.text)).join("")}
     <div class="style-sw" role="group" aria-label="Play style">${["ghost", "nonLethal", "lethal"].map(k => `<button data-style="${k}" aria-pressed="${k === style}">${{ ghost: "Ghost", nonLethal: "Non-lethal", lethal: "Lethal" }[k]}</button>`).join("")}</div>
     <p class="dim" style="font-size:14px;margin:8px 0 0">Play style changes one receipt line and the ghost bonus. The fee never moralises. <span class="kbd">P</span> cycles.</p>
   </div>
   <div class="rcpt-wrap"><div class="rcpt">
     <div class="c" style="display:flex;justify-content:center;gap:8px;align-items:center"><span class="ico" style="width:22px;height:22px">${I.office}</span><b style="letter-spacing:.16em">HALYARD OFFICE</b></div>
     <div class="c" style="color:var(--ink-dim)">Document storage · remittance</div>
     <div class="hr"></div>
     ${li("Contract", c.ref)}${li("Job", esc(c.title))}${li("Operative", "TALLY")}
     <div class="hr"></div>
     ${c.debrief.map(d => `<div class="remark">${esc(d)}</div>`).join("")}
     <div class="hr"></div>
     ${li("Fee ★", money(c.fee))}
     ${c.bonuses.map(b => li(`Bonus ${stars(b.star)} ${esc(b.text)}`, earned(b) ? money(b.amount) : money(b.amount), earned(b) ? "" : "lost")).join("")}
     <div class="hr"></div>
     ${li("Paid to operative", money(paid), "tot")}
     <div class="odd">${li("Received for contract", money(c.remitted))}</div>
     <div class="hr"></div>
     <div class="remark">${esc(c.receipt[style])}</div>
     <div class="tally">${esc(c.tallyLine.text.replace("{remitted}", money(c.remitted).slice(0, -3)).replace("{paid}", money(paid).slice(0, -3)))}${draft(c.tallyLine)}</div>
     <div style="position:relative;height:50px"><span class="stamp red" style="right:8px;top:10px;--r:-12deg;animation-delay:1.3s">Paid</span></div>
   </div></div></div>`;
}

function ledger(stage, circles) {
  const later = stage === "c1l1";
  const card = (ref, title, cls, x, y, extra = "") => cls === "paper"
    ? `<div class="mini-card paper" style="left:${x}px;top:${y}px"><div class="ref">${ref}</div><div class="tt">${esc(title)}</div>${extra}</div>`
    : `<div class="mini-card ${cls}" style="left:${x}px;top:${y}px"><div class="ref">${ref} <span class="tt">${esc(title)}</span></div>${extra}</div>`;
  const paidStamp = (d = .3) => `<span class="stamp red" style="right:14px;bottom:14px;--r:-10deg;font-size:16px;animation-delay:${d}s">Paid</span>`;
  let h = `<div class="board" id="board"><span class="lbl" style="left:30px;top:16px">Contracts</span><span class="lbl" style="left:370px;top:16px">Receipts</span><span class="lbl" style="left:680px;top:16px">Found intel</span>`;
  h += card("HO-0103", "not issued", "ghost", 60, 44);
  h += card("HO-0102", "not issued", "ghost", 52, 84);
  h += later ? card("HO-0101", "Open Plan", "paper", 44, 124, `<div class="tt">Pellam &amp; Strand</div>${paidStamp(.5)}`)
             : card("HO-0101", "sealed", "sealed", 44, 124);
  h += card("HO-0100", "Carbon Copy", "paper", 36, 164, `<div class="tt">Client: Halyard Office</div>${paidStamp(.2)}`);
  const rc = (ref, paid, got, x, y, d) => `<div class="note print paper" style="left:${x}px;top:${y}px;width:260px;animation-delay:${d}s"><span class="pin"></span><span class="src">Receipt · ${ref}</span>Paid to operative ${money(paid)}<br>Received for contract <span class="disc" data-disc="${ref}">${money(got)}</span></div>`;
  h += rc("HO-0100", 3000, 4800, 370, 50, .1);
  if (later) h += rc("HO-0101", 5000, 9600, 380, 200, .2);
  const note = (cls, src, html, x, y, w, d) => `<div class="note ${cls} paper" style="left:${x}px;top:${y}px;width:${w}px;animation-delay:${d}s;rotate:${((x + y) % 5) - 2}deg"><span class="pin"></span><span class="src">${src}</span>${html}</div>`;
  const stub = S.items.stubBook.replace("4,800.00", '<span class="disc" data-disc="stub">4,800.00</span>');
  const phone = S.notes.phone.replace("Same amount.", '<span class="disc" data-disc="phone">Same amount.</span>');
  const tlog = S.terminal.replace("Approved: auto.", '<span class="disc" data-disc2="auto">Approved: auto.</span>');
  h += note("memo", "Stub book", stub, 680, 50, 230, .2);
  h += note("slip", "Phone slip", phone, 930, 56, 220, .3);
  h += note("label", "Crate label", esc(S.notes.crate), 680, 210, 230, .4);
  h += note("print", "Backup log", tlog, 930, 220, 220, .5);
  h += note("white", "Whiteboard", esc(S.notes.whiteboard), 680, 380, 230, .6);
  h += note("memo", "Door sign", esc(S.notes.stairSign), 930, 400, 220, .7);
  if (later) {
    h += note("memo", "Keycard · HO-0101", esc(S.items.keycardL1), 40, 340, 270, .8);
    h += note("memo", "Data chip · HO-0101", esc(S.items.chip), 40, 460, 270, .9);
    h += note("memo", "Data drive · HO-0101", esc(S.items.drive), 380, 380, 260, 1);
  }
  if (circles) h += `<div class="tallynote" style="left:${later ? 380 : 370}px;top:${later ? 510 : 220}px">${later ? "4,800 ON EVERY STUB. 9,600 IN.<br>5,000 OUT. SAME NUMBER, TWICE." : "4,800 ON THE STUBS. 4,800 IN.<br>3,000 OUT. WHERE IS THE REST?"}<span class="draft">draft</span></div>`;
  h += `<svg class="threads" id="threads"></svg></div>`;
  return h;
}
function ledgerAfter(el, circles) {
  if (!circles) return;
  const board = el.querySelector("#board"), svg = el.querySelector("#threads");
  const br = board.getBoundingClientRect();
  const pt = q => { const n = board.querySelector(q); if (!n) return null; const r = n.getBoundingClientRect(); return { x: r.left - br.left + r.width / 2, y: r.top - br.top + r.height / 2, w: r.width, h: r.height }; };
  const ids = ['[data-disc="stub"]', '[data-disc="phone"]', '[data-disc="HO-0100"]', '[data-disc="HO-0101"]'].map(pt).filter(Boolean);
  let s = ids.map((p, i) => `<ellipse cx="${p.x}" cy="${p.y}" rx="${p.w / 2 + 10}" ry="${p.h / 2 + 7}" style="animation-delay:${.2 + i * .25}s"/>`).join("");
  const a = pt('[data-disc2="auto"]');
  if (a) s += `<ellipse cx="${a.x}" cy="${a.y}" rx="${a.w / 2 + 10}" ry="${a.h / 2 + 7}" style="animation-delay:1.2s;stroke:#e0505f"/><text x="${a.x + a.w / 2 + 14}" y="${a.y + 6}" fill="#ff8a96" font-size="22" font-weight="700" font-family="DejaVu Sans Mono, monospace">?</text>`;
  const link = [[2, 0], [0, 1], [2, 3]];
  for (const [i, j] of link) {
    const p = ids[i], q = ids[j]; if (!p || !q) continue;
    s += `<path d="M${p.x} ${p.y} Q ${(p.x + q.x) / 2} ${Math.max(p.y, q.y) + 50} ${q.x} ${q.y}"/>`;
  }
  svg.innerHTML = s;
}

function kit() {
  const k = (name, how, sw, wide) => `<div class="kitem ${wide ? "wide" : ""}"><div class="sw">${sw}</div><b>${name}</b>${how}</div>`;
  const paperSw = inner => `<div class="paper" style="width:88%;height:48px;display:grid;place-items:center;font:700 20px var(--font-type)">${inner}</div>`;
  return `<div class="kit"><h2>Graphics we'll use<small>one direction: dark flat top-down plan, paper only for documents · all CSS/SVG, no photos, no portraits, no CDN</small></h2>
  ${k("Contract card", "Paper colour + SVG noise and fibre layers. Ref in typewriter mono.", paperSw("HO-0100"))}
  ${k("Stamps", "Bordered caps through an SVG ink-gap filter. Drops in, tilted.", '<span class="stamp red" style="position:static;--r:-8deg">Paid</span>')}
  ${k("Lantern's hand", "Ink-blue chancery italic; only Lantern writes in ink. Ship a bundled OFL hand font.", '<span class="hand" style="color:#a9c9e6;font-size:24px">Count the exits.</span>')}
  ${k("Tally's pencil", "Graphite capitals, auditor ticks, rough boxes. Tally has no face: only the pencil.", '<span class="pencil" style="color:#c4c6cc">✓ ✓ ✓ &nbsp;WHICH ONES?</span>')}
  ${k("Receipt paper", "CSS-mask zig-zag strip, dotted leaders, prints in. Lantern's debrief on it.", '<div style="width:70%;height:56px;background:#efeadc;-webkit-mask:conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) bottom/12px 51% repeat-x,conic-gradient(from 135deg at top,#0000,#000 1deg 89deg,#0000 90deg) top/12px 51% repeat-x;display:grid;place-items:center;color:#1f1d1a;font:700 15px var(--font-type)">4,800.00</div>')}
  ${k("Field documents", "One paper per kind. Clue line gets a gold marker swipe (interactive.use).", '<div style="display:flex;gap:6px"><span class="paper" style="padding:6px 8px;background-color:#e3e1d8;color:#34488a;font:700 14px var(--font-type)">4,800.00</span><span class="paper" style="padding:6px 8px;background-color:#f0e3b8;font:14px var(--font-type)">slip</span><span class="paper" style="padding:6px 8px;background-color:#c9b386;font:700 14px var(--font-type)">label</span></div>')}
  ${k("Terminal logs", "Flat dark teal panel, mono, interactive.tech colour.", '<span style="font:15px var(--font-mono);color:#9fe3ee">Approved: <span class="hl" style="color:#071216">auto.</span></span>')}
  ${k("Chatter bubbles", "UI panel, role-colour edge, name + state pip, tail to the speaker.", '<div class="bubble" style="position:relative;left:0;bottom:0;animation:none;font-size:14px"><span class="nm"><span class="pip"></span>Brannock · calm</span>Forty-one steps.</div>')}
  ${k("Lantern radio", "Subtitle bar: lantern mark, name, level bars. Text only.", `<span style="display:flex;gap:8px;align-items:center">${who()}<span class="radio" style="position:static;transform:none;width:auto;padding:4px 8px;border:0;background:none"><span class="wave"><i></i><i style="animation-delay:.2s"></i><i style="animation-delay:.4s"></i></span></span></span>`)}
  ${k("Intel toast", "UI-kit toast: INTEL ADDED · ref + the line that joins the card.", `<div class="toast" style="position:static;width:90%;animation:none;padding:4px 10px"><small>${I.card} Intel added</small></div>`)}
  ${k("Map stills", "SVG from the map JSON and art tokens. Dimmed under the briefing; exits counted.", `<div style="width:100%;height:64px">${mapSVG({ items: H4_ITEMS, guards: H4_GUARDS, civs: H4_CIVS, player: [1, 9, 0], k: "kit" })}</div>`)}
  ${k("The Ledger board", "Dark felt, pinned papers, red thread and red-pencil circles as SVG paths.", '<svg width="180" height="56"><ellipse cx="45" cy="28" rx="34" ry="16" fill="none" stroke="#e0505f" stroke-width="2.4" filter="url(#rough)"/><path d="M78 30 Q 110 60 140 28" fill="none" stroke="#c43a4d" stroke-width="2"/><ellipse cx="150" cy="28" rx="24" ry="14" fill="none" stroke="#e0505f" stroke-width="2.4" filter="url(#rough)"/></svg>')}
  ${k("Drop props", "One per chapter. Flat 2-3 tone SVG/CSS props; ticket flips in CSS 3D.", '<svg viewBox="0 0 320 120" height="56"><path d="M120 40L160 20l40 20 8 80H112z" fill="#2c3a4c" stroke="#7889a3" stroke-width="3"/><rect x="200" y="30" width="70" height="46" rx="4" fill="#e9e2cf"/></svg>')}
  ${k("Marks", "Original line icons (1.8 stroke): Office mast and sail, Lantern lamp.", `<span style="display:flex;gap:18px;color:#e8ecf3"><span class="ico" style="width:34px;height:34px">${I.office}</span><span class="ico" style="width:34px;height:34px;color:var(--accent)">${I.lantern}</span></span>`)}
  ${k("Type", "System sans UI, typewriter mono papers, serif titles. All local.", '<span style="font:400 26px var(--font-serif)">Night Shift</span>')}
  ${k("Rules", "Text 14 px+, contrast 4.5:1+, colour never alone, reduced motion.", '<span class="kbd">14 px</span><span class="kbd">4.5:1</span>')}
  </div>`;
}

/* ---------- flow ---------- */
const st = {};
const SCREENS = [
  { g: "Prologue", l: "Title", t: "Chapter title card", d: "Once per chapter, before the first drop. Title and task from campaign.json; the contract list reads like a ledger index.", r: titleCard },
  { l: "Drop", t: "The drop", d: "The contract arrives in the operative's drop. The ticket slides out of the coat and turns over to the contract ref. One flavour line per chapter.", r: () => drop("HO-0100") },
  { l: "Dossier", t: "Dossier card · HO-0100", d: "Client, summary, dossier lines, fee and star bonuses. Lantern's margin note in ink. Re-read after the job: Tally's pencil finds the omission.", r: s => dossier("HO-0100", s.reread), a: (el, s) => dossierAfter(el, "HO-0100", s.reread), keys: [["R", "re-read"]] },
  { l: "Brief", t: "Briefing over the map still", d: "Lantern's last word, line by line over the dimmed floor. On \"Count the exits.\" the exits get counted on the map.", r: () => briefing("HO-0100") },
  { l: "Memo", t: "In level: reading a document", d: "Pick-up opens the paper itself; the clue line gets a marker swipe. Reading again adds the second note (noteOnRead).", r: pickupStub },
  { l: "Log", t: "In level: terminal log + intel toast", d: "The optional log. Reading it ticks the objective and adds field intel to the card (toast).", r: terminal },
  { l: "Chatter", t: "In level: guard chatter + Lantern on the radio", d: "Barks as bubbles over the speaker, name and state pip. Lantern speaks rarely, as a subtitle bar.", r: chatter },
  { l: "Receipt", t: "Debrief receipt · HO-0100", d: "Lantern's debrief is written on the receipt. Fee, bonuses earned or lost, the style line, Tally's pencil. One number does not add up.", r: s => debrief("HO-0100", s.style || "ghost"), keys: [["P", "play style"]] },
  { l: "Ledger", t: "The Ledger after the prologue", d: "Between levels. Contract cards stack, receipts and found intel get pinned. Press D to preview how discrepancies get circled later.", r: s => ledger("prologue", s.disc), wait: 1300, a: (el, s) => ledgerAfter(el, s.disc), keys: [["D", "circles"]] },
  { g: "Ch 1", l: "Drop", t: "The drop · chapter 1", d: "New chapter, new drop. Locker opens, envelope turns over to the contract ref.", r: () => drop("HO-0101") },
  { l: "Dossier", t: "Dossier card · HO-0101", d: "A real client now. Re-read boxes what the card does not say about the client.", r: s => dossier("HO-0101", s.reread), a: (el, s) => dossierAfter(el, "HO-0101", s.reread), keys: [["R", "re-read"]] },
  { l: "Brief", t: "Briefing · Open Plan", d: "No guards on this floor. The keycard pings near the printer. c1-l1 has no map yet: floor 4 stands in.", r: () => briefing("HO-0101") },
  { l: "Moments", t: "In level: chips, keycard, intel toast", d: "Item notes pop beside the player. The first chip unlocks the field intel line on the card.", r: l1Moments },
  { l: "Receipt", t: "Debrief receipt · HO-0101", d: "\"Keep the receipt.\" The odd number repeats: received 9,600 is two stubs.", r: s => debrief("HO-0101", s.style || "ghost"), keys: [["P", "play style"]] },
  { l: "Ledger", t: "The Ledger after Open Plan", d: "Two receipts, more intel. Tally circles the repeating number and threads it to the stubs and the phone slip.", r: s => ledger("c1l1", s.disc !== false), wait: 1300, a: (el, s) => ledgerAfter(el, s.disc !== false), keys: [["D", "circles"]] },
  { g: "Kit", l: "Graphics", t: "Graphics we'll use", d: "Every element and how it is made. Draft tags mark text written for this mock, not yet in content/story.", r: kit }
];
let cur = 0, showId = 0;
const stage = document.getElementById("stage"), cap = document.getElementById("cap"), steps = document.getElementById("steps");
document.getElementById("brandMark").innerHTML = I.office;

function buildSteps() {
  steps.innerHTML = SCREENS.map((s, i) => (s.g ? `<span class="grp">${s.g}</span>` : "") + `<button class="chip" data-i="${i}" title="${esc(s.t)}">${i + 1}</button>`).join("");
}
function show(i, keepState) {
  cur = Math.max(0, Math.min(SCREENS.length - 1, i));
  const sc = SCREENS[cur], s = (st[cur] = st[cur] || {});
  stage.innerHTML = sc.r(s);
  // measured hooks wait for the fade-ins, which move and tilt the papers they measure
  if (sc.a) { const id = ++showId; setTimeout(() => id === showId && sc.a(stage, s), sc.wait || 0); }
  steps.querySelectorAll(".chip").forEach(c => c.removeAttribute("aria-current"));
  steps.querySelector(`[data-i="${cur}"]`).setAttribute("aria-current", "step");
  const keys = [["←", "back"], ["→", "next"], ...(sc.keys || [])].map(([k, v]) => `<span class="kbd">${k}</span> ${v}`).join(" &nbsp;");
  cap.innerHTML = `<b>${cur + 1}. ${esc(sc.t)}</b><span class="dim">${esc(sc.d)}</span><span class="keys">${keys}</span>`;
  document.getElementById("back").disabled = cur === 0;
  document.getElementById("next").disabled = cur === SCREENS.length - 1;
  if (!keepState && location.hash !== "#" + (cur + 1)) history.replaceState(null, "", "#" + (cur + 1));
}
function act(name) {
  const s = st[cur] = st[cur] || {};
  if (name === "reread" && SCREENS[cur].keys?.some(k => k[0] === "R")) s.reread = !s.reread;
  else if (name === "style" && SCREENS[cur].keys?.some(k => k[0] === "P")) { const o = ["ghost", "nonLethal", "lethal"]; s.style = o[(o.indexOf(s.style || "ghost") + 1) % 3]; }
  else if (name === "disc" && SCREENS[cur].keys?.some(k => k[0] === "D")) s.disc = cur === 14 ? s.disc === false : !s.disc;
  else return;
  show(cur, true);
}
document.getElementById("next").onclick = () => show(cur + 1);
document.getElementById("back").onclick = () => show(cur - 1);
steps.onclick = e => { const b = e.target.closest(".chip"); if (b) show(+b.dataset.i); };
stage.onclick = e => {
  const b = e.target.closest("[data-act],[data-style]"); if (!b) return;
  if (b.dataset.act) act(b.dataset.act);
  else { (st[cur] = st[cur] || {}).style = b.dataset.style; show(cur, true); }
};
document.addEventListener("keydown", e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const k = e.key;
  if (k === "ArrowRight" || k === "PageDown" || k === " ") { e.preventDefault(); show(cur + 1); }
  else if (k === "ArrowLeft" || k === "PageUp") { e.preventDefault(); show(cur - 1); }
  else if (k === "Home") show(0);
  else if (k === "End") show(SCREENS.length - 1);
  else if (k === "r" || k === "R") act("reread");
  else if (k === "p" || k === "P") act("style");
  else if (k === "d" || k === "D") act("disc");
});
window.addEventListener("hashchange", () => { const n = parseInt(location.hash.slice(1), 10); if (n && n - 1 !== cur) show(n - 1); });
buildSteps();
show((parseInt(location.hash.slice(1), 10) || 1) - 1);
window.__story = { show, act, count: SCREENS.length };
})();
