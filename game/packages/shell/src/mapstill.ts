// A still of a game map as an SVG string, in the game's plan look: room floors by kind, walls rim then core, doors, exits.
// Built from the map JSON (game/maps/<id>.json), floor 0, so menus need no renderer.

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// Art pack room tints (packs/art tokens, darkened for the plan).
const FLOOR: Record<string, string> = {
  office: "#1f1d1a", corridor: "#171e27", server: "#18212a", lounge: "#211b22", storage: "#1c1d20", stairwell: "#1b1e24",
  lobby: "#1a1f26", records: "#1e1c19", vault: "#1c1b21",
};

export interface MapPoint {
  id: string;
  x: number;
  y: number;
}

export interface MapPin {
  x: number;
  y: number;
  // lead: the device or spot an opportunity note names, pinned once the note is read.
  kind: "main" | "opt" | "exit" | "key" | "lead";
  label?: string;
  // An exit that is locked, or locks once an objective is done (U3-4): drawn with a padlock and this note.
  lock?: "locked" | "later";
}

// Live marks over the still, in tile units: where the player stands and where to go.
export interface MapMarks {
  you?: { x: number; y: number; rot?: number };
  // "YOU" by default; the briefing says "START".
  youLabel?: string;
  pins?: MapPin[];
}

export interface MapStillOptions {
  marks?: MapMarks;
  // Size of mark labels in tiles; larger maps drawn small need larger labels.
  markTextTiles?: number;
  // Number the exits (stairs) on the still.
  exits?: boolean;
  // Delay before the numbers appear, in seconds, so they land on "Count the exits".
  exitsDelay?: number;
  // A guard with a sweeping cone, for the title backdrop.
  sweep?: boolean | "still";
  labels?: boolean;
  // Unique prefix for SVG ids when several stills share a page.
  key?: string;
}

function floor0(map: unknown): Obj {
  const m = isObj(map) ? map : {};
  const f = arr(m.floors)[0];
  return isObj(f) ? f : {};
}

// The map generator splits one room into numbered rect pieces ("Open plan (2)"); players see one room, one name.
const roomName = (r: Obj) => String(r.label ?? r.id).replace(/\s*\(\d+\)$/, "");

// One label per room name, on its largest piece that has room for text.
function labelRooms(f: Obj): Obj[] {
  const best = new Map<string, Obj>();
  const area = (r: Obj) => (isObj(r.rect) ? n(r.rect.w) * n(r.rect.h) : 0);
  for (const r of arr(f.rooms).filter(isObj)) {
    const rc = isObj(r.rect) ? r.rect : {};
    if (n(rc.w) < 3 || n(rc.h) < 2) continue;
    const k = roomName(r);
    const cur = best.get(k);
    if (!cur || area(r) > area(cur)) best.set(k, r);
  }
  return [...best.values()];
}

export function mapSize(map: unknown): { w: number; h: number } {
  const m = isObj(map) && isObj(map.size) ? map.size : {};
  return { w: n(m.w) || 24, h: n(m.h) || 16 };
}

const entities = (map: unknown) => arr(floor0(map).entities).filter(isObj);
const at = (e: Obj) => (isObj(e.at) ? { x: n(e.at.x), y: n(e.at.y) } : { x: 0, y: 0 });

// Ways out of the level: the stairs entities, numbered top-left first so the count reads in order.
export function mapExits(map: unknown): MapPoint[] {
  return entities(map)
    .filter((e) => String(e.asset).startsWith("stairs."))
    .map((e) => ({ id: String(e.id ?? ""), ...at(e) }))
    .sort((a, b) => a.y - b.y || a.x - b.x);
}

export function mapGuards(map: unknown): (MapPoint & { rot: number })[] {
  return entities(map)
    .filter((e) => String(e.asset).startsWith("guard."))
    .map((e) => ({ id: String(e.id ?? ""), ...at(e), rot: n(e.rot) }));
}

export function mapStill(map: unknown, o: MapStillOptions = {}): string {
  const f = floor0(map);
  const { w, h } = mapSize(map);
  const k = o.key ?? "m";
  const kindOf = new Map<string, string>();
  for (const z of arr(f.zones).filter(isObj)) kindOf.set(String(z.id), String(z.kind ?? ""));
  let s = `<svg class="mapstill" viewBox="-0.5 -0.5 ${w + 1} ${h + 1}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">`;
  s += `<defs><pattern id="${k}-grid" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M1 0H0V1" fill="none" stroke="#1a202b" stroke-width=".03"/></pattern>`;
  s += `<radialGradient id="${k}-cone" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="scale(6)"><stop offset="0" stop-color="#e0a24a" stop-opacity="0"/><stop offset=".15" stop-color="#e0a24a" stop-opacity=".3"/><stop offset="1" stop-color="#e0a24a" stop-opacity="0"/></radialGradient></defs>`;
  s += `<rect x="0" y="0" width="${w}" height="${h}" fill="#141922"/>`;
  for (const r of arr(f.rooms).filter(isObj)) {
    const rc = isObj(r.rect) ? r.rect : {};
    const fill = FLOOR[kindOf.get(String(r.id)) ?? ""] ?? "#1a1e25";
    s += `<rect x="${n(rc.x)}" y="${n(rc.y)}" width="${n(rc.w)}" height="${n(rc.h)}" fill="${fill}"${r.lit === false ? ' opacity=".6"' : ""}/>`;
  }
  s += `<rect x="0" y="0" width="${w}" height="${h}" fill="url(#${k}-grid)"/>`;
  for (const b of arr(f.blocks).filter(isObj)) s += `<rect x="${n(b.x)}" y="${n(b.y)}" width="${n(b.w)}" height="${n(b.h)}" fill="#2a3240"/>`;
  // Walls: every rim first, then every core, so joins have no seams.
  const band = (e: Obj, grow: number, fill: string) => {
    const x = n(e.x), y = n(e.y), len = n(e.len), t = 0.125 + grow * 2, ex = 0.0625 + grow;
    return e.axis === "v"
      ? `<rect x="${x - t / 2}" y="${y - ex}" width="${t}" height="${len + ex * 2}" fill="${fill}"/>`
      : `<rect x="${x - ex}" y="${y - t / 2}" width="${len + ex * 2}" height="${t}" fill="${fill}"/>`;
  };
  const edges = arr(f.edges).filter(isObj).filter((e) => e.blocks !== "move");
  for (const e of edges) s += band(e, 0.01, "#5a6374");
  for (const e of edges) s += band(e, -0.02, "#a9b1be");
  for (const e of entities(map)) {
    const a = String(e.asset);
    const p = at(e);
    if (a.startsWith("door.")) {
      const rot = n(e.rot);
      const horiz = rot === 0 || rot === 180;
      s += horiz
        ? `<rect x="${p.x + 0.08}" y="${p.y - 0.06}" width=".84" height=".12" fill="#8a7a5f"/>`
        : `<rect x="${p.x - 0.06}" y="${p.y + 0.08}" width=".12" height=".84" fill="#8a7a5f"/>`;
    } else if (a.startsWith("stairs.")) {
      s += `<rect x="${p.x + 0.1}" y="${p.y + 0.1}" width=".8" height=".8" fill="#1b2420" stroke="#9db35c" stroke-width=".06"/>`;
      for (let i = 1; i < 4; i++) s += `<line x1="${p.x + 0.15}" x2="${p.x + 0.85}" y1="${p.y + 0.1 + i * 0.2}" y2="${p.y + 0.1 + i * 0.2}" stroke="#9db35c" stroke-width=".03"/>`;
    }
  }
  if (o.labels !== false)
    for (const r of labelRooms(f)) {
      const rc = isObj(r.rect) ? r.rect : {};
      s += `<text x="${n(rc.x) + 0.3}" y="${n(rc.y) + 0.7}" font-size=".5" font-weight="700" fill="#7d889b" font-family="Inter, Segoe UI, DejaVu Sans, sans-serif" letter-spacing=".04">${esc(roomName(r).toUpperCase())}</text>`;
    }
  if (o.sweep) {
    const g = mapGuards(map)[0];
    if (g) {
      const cx = g.x + 0.5, cy = g.y + 0.5;
      // Cone drawn pointing +x at the origin, then placed. SMIL rotates about that origin, which CSS transforms on SVG do not.
      const anim = o.sweep === "still" ? "" : '<animateTransform attributeName="transform" type="rotate" values="-18;22;-18" dur="12s" repeatCount="indefinite"/>';
      s += `<g transform="translate(${cx} ${cy}) rotate(${g.rot})"><g class="sweep">${anim}<path d="M0 0L5.2 -3A6 6 0 0 1 5.2 3Z" fill="url(#${k}-cone)"/></g></g>`;
      s += `<circle cx="${cx}" cy="${cy}" r=".32" fill="#10141b" stroke="#d9677a" stroke-width=".08"/>`;
    }
  }
  if (o.exits) {
    const d = o.exitsDelay ?? 0;
    mapExits(map).forEach((x, i) => {
      const cx = x.x + 0.5, cy = x.y + 0.5, delay = d + i * 0.45;
      s += `<g class="exit-n" style="animation-delay:${delay}s"><circle cx="${cx}" cy="${cy}" r=".72" fill="rgba(10,13,19,.85)" stroke="#9db35c" stroke-width=".1"/>` +
        `<text x="${cx}" y="${cy + 0.27}" text-anchor="middle" font-size=".8" font-weight="700" fill="#c9dd8a" font-family="DejaVu Sans Mono, monospace">${i + 1}</text></g>`;
    });
  }
  if (o.marks) s += marksSvg(o.marks, o.markTextTiles ?? Math.max(0.7, Math.max(w, h) / 34), w, h);
  return s + "</svg>";
}

const PIN_COL: Record<MapPin["kind"], string> = { main: "#ffd166", opt: "#c9b27a", exit: "#9db35c", key: "#6cc3e0", lead: "#d79bf0" };

// Label boxes in tile units: kept inside the map and off each other, so no name clips or lands on another (U3-6).
export function placeLabels(items: { x: number; y: number; text: string }[], fs: number, w: number, h: number): { x: number; y: number }[] {
  const placed: { l: number; t: number; r: number; b: number }[] = [];
  return items.map((it) => {
    const half = (it.text.length * fs * 0.58) / 2;
    const x = Math.min(Math.max(it.x, half), Math.max(half, w - half));
    let y = Math.min(Math.max(it.y, fs), h);
    for (let n = 0; n < 8; n++) {
      const hit = placed.find((q) => x - half < q.r && x + half > q.l && y - fs < q.b && y > q.t);
      if (!hit) break;
      // Down first; at the bottom edge go up past the box instead.
      y = hit.b + fs <= h ? hit.b + fs : hit.t - 0.05;
    }
    placed.push({ l: x - half, t: y - fs, r: x + half, b: y + 0.1 });
    return { x, y };
  });
}

function padlock(x: number, y: number, r: number, c: string): string {
  return `<g class="lock"><path d="M${x - r * 0.45} ${y - r * 0.2}v${-r * 0.35}a${r * 0.45} ${r * 0.45} 0 0 1 ${r * 0.9} 0v${r * 0.35}" fill="none" stroke="${c}" stroke-width="${r * 0.22}"/>` +
    `<rect x="${x - r * 0.65}" y="${y - r * 0.2}" width="${r * 1.3}" height="${r}" rx="${r * 0.15}" fill="${c}" stroke="#0b0e14" stroke-width="${r * 0.12}"/></g>`;
}

function marksSvg(m: MapMarks, fs: number, w: number, h: number): string {
  let s = "";
  const r = fs * 0.5;
  const pins = m.pins ?? [];
  const text = (p: MapPin) => (p.label ? `${p.label}${p.lock === "later" ? " (locks behind you)" : p.lock === "locked" ? " (locked)" : ""}` : "");
  const spots = placeLabels(pins.map((p) => ({ x: p.x, y: p.y + r + fs, text: text(p) })), fs, w, h);
  pins.forEach((p, i) => {
    const c = PIN_COL[p.kind];
    s += `<g class="pin pin-${p.kind}"><path d="M${p.x} ${p.y - r}L${p.x + r} ${p.y}L${p.x} ${p.y + r}L${p.x - r} ${p.y}Z" fill="${c}" stroke="#0b0e14" stroke-width="${r * 0.3}"/>`;
    if (p.lock) s += padlock(p.x + r * 1.4, p.y - r * 0.6, r * 1.2, p.lock === "locked" ? "#ec5b6f" : "#e8a948");
    const t = text(p);
    if (t)
      s += `<text x="${spots[i]!.x}" y="${spots[i]!.y}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="${c}" stroke="#0b0e14" stroke-width="${fs * 0.22}" paint-order="stroke" font-family="Inter, Segoe UI, DejaVu Sans, sans-serif">${esc(t)}</text>`;
    s += "</g>";
  });
  if (m.you) {
    const { x, y } = m.you;
    const a = ((m.you.rot ?? 0) * Math.PI) / 180;
    // A plain heading arrow: the old ring with a line read as a media play button (art critic round 3 A3-14).
    const pt = (d: number, ang: number) => `${(x + Math.cos(a + ang) * d).toFixed(2)} ${(y + Math.sin(a + ang) * d).toFixed(2)}`;
    s += `<g class="you"><path d="M${pt(r * 2.2, 0)}L${pt(r * 1.6, 2.5)}L${pt(r * 0.6, Math.PI)}L${pt(r * 1.6, -2.5)}Z" fill="#6fcf7a" stroke="#0b0e14" stroke-width="${r * 0.3}" stroke-linejoin="round"/>` +
      `<text x="${x}" y="${y - r * 3}" text-anchor="middle" font-size="${fs}" font-weight="800" fill="#6fcf7a" stroke="#0b0e14" stroke-width="${fs * 0.22}" paint-order="stroke" font-family="Inter, Segoe UI, DejaVu Sans, sans-serif">${esc(m.youLabel ?? "YOU")}</text></g>`;
  }
  return s;
}
