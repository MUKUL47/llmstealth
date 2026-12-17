// Builds a schema v3 map from an ASCII tile-ownership grid. Walls are derived: every edge between two different zones
// (or a zone and the map border) is a wall unless a door sits on it, it is listed as open, or it is glass.
// '#' marks solid tiles (pillars, risers); they become `blocks` and need no wall around them.

export const A = (asset, x, y, rot = 0, id, overrides) => ({ asset, at: { x, y }, rot, ...(id ? { id } : {}), ...(overrides ? { overrides } : {}) });
export const wp = (x, y, pause, face) => ({ floor: 0, at: { x, y }, ...(pause ? { pause, face } : {}) });

// Edge unit a door or partition occupies: rot 0/180 sits on the horizontal edge at the top of its tile.
export const doorUnit = (e) => (e.rot % 180 === 0 ? `h${e.at.x},${e.at.y}` : `v${e.at.x},${e.at.y}`);

export function parseGrid(rows, legend) {
  const H = rows.length;
  const W = rows[0].length;
  const grid = rows.map((r, y) => {
    if (r.length !== W) throw new Error(`row ${y} is ${r.length} wide, expected ${W}`);
    return [...r].map((ch) => {
      if (ch === "#") return "#";
      const z = legend[ch];
      if (!z) throw new Error(`row ${y}: no zone for '${ch}'`);
      return z;
    });
  });
  return { W, H, grid };
}

function rectsOf(grid, W, H, id) {
  const used = grid.map((r) => r.map(() => false));
  const out = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (grid[y][x] !== id || used[y][x]) continue;
      let w = 0;
      while (x + w < W && grid[y][x + w] === id && !used[y][x + w]) w++;
      let h = 1;
      for (; y + h < H; h++) {
        let ok = true;
        for (let i = 0; i < w; i++) if (grid[y + h][x + i] !== id || used[y + h][x + i]) { ok = false; break; }
        if (!ok) break;
      }
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) used[y + j][x + i] = true;
      out.push({ x, y, w, h });
    }
  return out;
}

const J = (o) => JSON.stringify(o).replace(/":/g, '": ').replace(/,"/g, ', "').replace(/,\{/g, ", {");
const L = (arr, ind) => arr.map((o) => ind + J(o)).join(",\n");

// spec: { name, seed, label, rows, legend: {char: zoneId}, zones: {zoneId: {name, kind, access, light, roles, lit}},
//   open: ["v6,8", ...] edge units with no wall, glass: [...] edge units that block movement only,
//   walls: [...] extra wall units inside one zone, segments: [...] angled walls, arcs: [...] curved walls (schema v3
//   shapes, sixteenths of a tile; list the grid units they replace in `open`), entities, routes }
export function buildMap(spec) {
  const { W, H, grid } = parseGrid(spec.rows, spec.legend);
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? "OFF" : grid[y][x]);
  const doors = new Set(spec.entities.filter((e) => e.asset === "door.basic").map(doorUnit));
  const open = new Set(spec.open ?? []);
  const glass = new Set(spec.glass ?? []);
  const walls = new Set(spec.walls ?? []);
  for (const u of [...doors, ...open, ...glass]) {
    const m = /^([hv])(\d+),(\d+)$/.exec(u);
    const [x, y] = [Number(m[2]), Number(m[3])];
    const [a, b] = m[1] === "h" ? [at(x, y - 1), at(x, y)] : [at(x - 1, y), at(x, y)];
    if (a === b || a === "OFF" || b === "OFF" || a === "#" || b === "#") throw new Error(`${u} is not between two zones (${a}|${b})`);
  }
  const kind = (u, a, b) => {
    if (a === "#" || b === "#" || (a === "OFF" && b === "OFF")) return null;
    if (walls.has(u)) return "both";
    if (a === b || doors.has(u) || open.has(u)) return null;
    return glass.has(u) ? "move" : "both";
  };
  const edges = [];
  for (let y = 0; y <= H; y++) {
    let cur = null;
    for (let x = 0; x <= W; x++) {
      const k = x < W ? kind(`h${x},${y}`, at(x, y - 1), at(x, y)) : null;
      if (cur && cur.k === k) { cur.len++; continue; }
      if (cur && cur.k) edges.push({ x: cur.x, y, len: cur.len, axis: "h", ...(cur.k !== "both" ? { blocks: cur.k } : {}) });
      cur = { x, k, len: 1 };
    }
  }
  for (let x = 0; x <= W; x++) {
    let cur = null;
    for (let y = 0; y <= H; y++) {
      const k = y < H ? kind(`v${x},${y}`, at(x - 1, y), at(x, y)) : null;
      if (cur && cur.k === k) { cur.len++; continue; }
      if (cur && cur.k) edges.push({ x, y: cur.y, len: cur.len, axis: "v", ...(cur.k !== "both" ? { blocks: cur.k } : {}) });
      cur = { y, k, len: 1 };
    }
  }
  const zones = [];
  const rooms = [];
  for (const [id, z] of Object.entries(spec.zones)) {
    const rs = rectsOf(grid, W, H, id);
    if (!rs.length) throw new Error(`zone ${id} has no tiles`);
    const { lit, ...rest } = z;
    zones.push({ id, ...rest, roles: rest.roles ?? [], rects: rs });
    rs.slice().sort((a, b) => b.w * b.h - a.w * a.h).forEach((r, i) =>
      rooms.push({ id: i ? `${id}-${i + 1}` : id, label: i ? `${z.name} (${i + 1})` : z.name, rect: r, lit: lit ?? z.light > 0.3 }));
  }
  for (const row of grid) for (const id of row) if (id !== "#" && !spec.zones[id]) throw new Error(`grid uses zone ${id} with no definition`);
  const blocks = rectsOf(grid, W, H, "#");
  const out = `{
  "schemaVersion": 3,
  "name": ${JSON.stringify(spec.name)},
  "tile": 12,
  "size": {"w": ${W}, "h": ${H}},
  "seed": ${spec.seed},
  "floors": [
    {
      "id": 0,
      "label": ${JSON.stringify(spec.label)},
      "rooms": [
${L(rooms, "        ")}
      ],
      "blocks": [${blocks.length ? "\n" + L(blocks, "        ") + "\n      " : ""}],
      "edges": [
${L(edges, "        ")}
      ],
${spec.segments?.length ? `      "segments": [\n${L(spec.segments, "        ")}\n      ],\n` : ""}${spec.arcs?.length ? `      "arcs": [\n${L(spec.arcs, "        ")}\n      ],\n` : ""}      "zones": [
${L(zones, "        ")}
      ],
      "entities": [
${L(spec.entities, "        ")}
      ]
    }
  ],
  "routes": [${spec.routes?.length ? "\n" + L(spec.routes, "    ") + "\n  " : ""}]
}
`;
  JSON.parse(out);
  return { json: out, W, H, grid, counts: { rooms: rooms.length, blocks: blocks.length, edges: edges.length, entities: spec.entities.length } };
}
