import { truncDiv } from "@llmstealth/core";
import type { RunResult } from "./run.js";

// Win-rate bands per style, permille, at normal difficulty. Data, so design can move them without touching the bots.
export interface DifficultyTarget {
  style: string;
  minWin: number;
  maxWin: number;
}

export const DEFAULT_TARGETS: readonly DifficultyTarget[] = [
  { style: "ghost", minWin: 600, maxWin: 850 },
  { style: "normal", minWin: 250, maxWin: 500 },
  { style: "reckless", minWin: 0, maxWin: 99 },
];

export interface StyleRow {
  map: string;
  style: string;
  runs: number;
  wins: number;
  winPermille: number;
  caught: number;
  timeouts: number;
  stuck: number;
  // Mean ticks to finish over wins only; 0 when none won.
  meanWinTicks: number;
  meanSpots: number;
  // Permille of meterMax: the worst moment of the median run and of the worst run.
  medianMaxMeter: number;
  peakMaxMeter: number;
  verdict: "ok" | "too_easy" | "too_hard" | "no_target";
}

export interface GuardRow {
  name: string;
  route: string;
  catches: number;
  spots: number;
  sightTicks: number;
  // Highest meter over all runs, permille.
  peakMeter: number;
  // Never filled the meter past curious in any run.
  useless: boolean;
}

export interface HeatCell {
  x: number;
  y: number;
  catches: number;
  spots: number;
  // Mean estimated light at the tile at catch time, permille; -1 when only spots.
  light: number;
}

export interface MapReport {
  map: string;
  runs: number;
  rows: StyleRow[];
  verdict: string;
  guards: GuardRow[];
  heat: HeatCell[];
}

const mean = (xs: readonly number[]): number => (xs.length === 0 ? 0 : truncDiv(xs.reduce((a, b) => a + b, 0), xs.length));
const byNum = (a: number, b: number) => a - b;
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
// Below this a guard only ever glanced: curious, never suspicious.
const USEFUL_METER = 333334;

export function aggregate(results: readonly RunResult[], targets: readonly DifficultyTarget[] = DEFAULT_TARGETS): MapReport[] {
  const maps = [...new Set(results.map((r) => r.map))].sort(byStr);
  return maps.map((map) => {
    const rs = results.filter((r) => r.map === map);
    const styles = [...new Set(rs.map((r) => r.style))].sort(byStr);
    const rows = styles.map((style): StyleRow => {
      const xs = rs.filter((r) => r.style === style);
      const wins = xs.filter((r) => r.outcome === "win");
      const meters = xs.map((r) => r.maxMeter).sort(byNum);
      const winPermille = truncDiv(wins.length * 1000, xs.length);
      const t = targets.find((x) => x.style === style);
      return {
        map,
        style,
        runs: xs.length,
        wins: wins.length,
        winPermille,
        caught: xs.filter((r) => r.outcome === "caught").length,
        timeouts: xs.filter((r) => r.outcome === "timeout").length,
        stuck: xs.filter((r) => r.outcome === "stuck").length,
        meanWinTicks: mean(wins.map((r) => r.ticks)),
        meanSpots: truncDiv(xs.reduce((a, r) => a + r.spots, 0) * 1000, xs.length),
        medianMaxMeter: truncDiv(meters[truncDiv(meters.length, 2)] ?? 0, 1000),
        peakMaxMeter: truncDiv(meters[meters.length - 1] ?? 0, 1000),
        verdict: !t ? "no_target" : winPermille > t.maxWin ? "too_easy" : winPermille < t.minWin ? "too_hard" : "ok",
      };
    });
    const guards = new Map<string, GuardRow>();
    for (const r of rs) {
      for (const g of r.guards) {
        const row = guards.get(g.name) ?? { name: g.name, route: g.route, catches: 0, spots: 0, sightTicks: 0, peakMeter: 0, useless: true };
        row.catches += g.catches;
        row.spots += g.spots;
        row.sightTicks += g.sightTicks;
        row.peakMeter = Math.max(row.peakMeter, truncDiv(g.maxMeter, 1000));
        if (g.maxMeter >= USEFUL_METER) row.useless = false;
        guards.set(g.name, row);
      }
    }
    const heat = new Map<string, HeatCell & { lights: number[] }>();
    const cell = (x: number, y: number) => {
      const k = `${x},${y}`;
      let c = heat.get(k);
      if (!c) heat.set(k, (c = { x, y, catches: 0, spots: 0, light: -1, lights: [] }));
      return c;
    };
    for (const r of rs) {
      if (r.catchTile) {
        const c = cell(r.catchTile[0], r.catchTile[1]);
        c.catches++;
        if (r.catchLight !== undefined) c.lights.push(r.catchLight);
      }
      for (const [x, y] of r.spotTiles) cell(x, y).spots++;
    }
    const heatList = [...heat.values()]
      .map(({ lights, ...c }) => ({ ...c, light: lights.length > 0 ? mean(lights) : -1 }))
      .sort((a, b) => b.catches - a.catches || b.spots - a.spots || a.y - b.y || a.x - b.x);
    return {
      map,
      runs: rs.length,
      rows,
      verdict: mapVerdict(rows),
      guards: [...guards.values()].sort((a, b) => b.catches - a.catches || b.spots - a.spots || byStr(a.name, b.name)),
      heat: heatList,
    };
  });
}

// Careful play decides the verdict first: if a ghost cannot win the map is too hard whatever else happens.
export function mapVerdict(rows: readonly StyleRow[]): string {
  const v = (s: string) => rows.find((r) => r.style === s)?.verdict;
  const parts = rows.filter((r) => r.verdict !== "ok" && r.verdict !== "no_target").map((r) => `${r.style} ${r.verdict.replace("_", " ")}`);
  if (parts.length === 0) return "on target";
  if (v("ghost") === "too_hard") return `too hard (${parts.join(", ")})`;
  if (v("ghost") === "too_easy" || v("normal") === "too_easy" || v("reckless") === "too_easy") return `too easy (${parts.join(", ")})`;
  return `too hard (${parts.join(", ")})`;
}

const pct = (permille: number) => `${truncDiv(permille, 10)}.${permille % 10}%`;

export function formatReport(reports: readonly MapReport[]): string {
  const out: string[] = [];
  for (const m of reports) {
    out.push(`== ${m.map} (${m.runs} runs): ${m.verdict}`);
    out.push("style     runs  win     caught timeout stuck  win-time  spots/run  closest(median/peak)  verdict");
    for (const r of m.rows) {
      out.push(
        [
          r.style.padEnd(9),
          String(r.runs).padStart(4),
          pct(r.winPermille).padStart(6),
          String(r.caught).padStart(7),
          String(r.timeouts).padStart(7),
          String(r.stuck).padStart(5),
          `${truncDiv(r.meanWinTicks, 20)}s`.padStart(9),
          `${truncDiv(r.meanSpots, 1000)}.${truncDiv(r.meanSpots % 1000, 100)}`.padStart(10),
          `${pct(r.medianMaxMeter)} / ${pct(r.peakMaxMeter)}`.padStart(21),
          ` ${r.verdict}`,
        ].join(" "),
      );
    }
    out.push("guards (catches, spots, peak meter, sight ticks):");
    for (const g of m.guards) out.push(`  ${g.name.padEnd(20)} ${(g.route || "post").padEnd(10)} c=${g.catches} s=${g.spots} peak=${pct(g.peakMeter)} sight=${g.sightTicks}${g.useless ? "  USELESS" : ""}`);
    out.push("hot tiles (catches, spots, est. light at catch):");
    for (const c of m.heat.slice(0, 10)) out.push(`  (${c.x},${c.y}) c=${c.catches} s=${c.spots}${c.light >= 0 ? ` light=${c.light}` : ""}`);
  }
  return out.join("\n");
}
