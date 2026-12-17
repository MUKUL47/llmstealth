import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const PACKAGES = fileURLToPath(new URL("../..", import.meta.url));

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir).sort()) {
    if (name === "node_modules") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const pkgDirs = readdirSync(PACKAGES).sort().map((n) => join(PACKAGES, n)).filter((p) => statSync(p).isDirectory());

function filesIn(sub: string, ext: RegExp): string[] {
  const out: string[] = [];
  for (const p of pkgDirs) {
    try {
      out.push(...walk(join(p, sub)).filter((f) => ext.test(f)));
    } catch {
      // package has no such folder
    }
  }
  return out;
}

const rel = (f: string) => f.slice(PACKAGES.length);

describe("source hygiene", () => {
  // A leftover compiled file next to a .ts makes vite load it instead of the source, so tests go green on old code.
  it("has no .js or .d.ts file in packages/*/src or packages/*/test", () => {
    const stale = [...filesIn("src", /\.(js|d\.ts)$/), ...filesIn("test", /\.(js|d\.ts)$/)].map(rel);
    expect(stale).toEqual([]);
  });

  it("test files import sources with .ts, never .js", () => {
    const bad = filesIn("test", /\.ts$/).filter((f) => /from "\.[^"]*\.js"/.test(readFileSync(f, "utf8"))).map(rel);
    expect(bad).toEqual([]);
  });

  const BANNED: Array<[string, RegExp]> = [
    ["Math.random", /\bMath\.random\b/],
    ["Date.now", /\bDate\.now\b/],
    ["new Date", /\bnew Date\b/],
    ["performance.now", /\bperformance\.now\b/],
    ["crypto.getRandomValues", /\bgetRandomValues\b/],
    ["comparator-less .sort()", /\.sort\(\s*\)/],
  ];
  // Frame timing for the render loop, and sound variation in audio that only listens to the bus; neither feeds the
  // simulation.
  const ALLOW: Record<string, string[]> = {
    "client/src/game.ts": ["performance.now"],
    "audio/src/create.ts": ["performance.now"],
    "audio/src/synth.ts": ["Math.random"],
  };

  const srcFiles = filesIn("src", /\.ts$/);

  // Engine math that may differ between browsers or JS engines. Applies to sim packages only: the client and
  // renderers may use trig freely because they never feed the world. `**` is banned too (it lowers to Math.pow
  // for non-integer operands and cannot be told apart by a scan); use repeated multiplication.
  const SIM_PACKAGES = ["core", "gameplay-base", "schema", "plugins", "content-base", "input", "actions", "world-rules", "senses", "npc", "combat", "missions", "distractions", "bots", "director"];
  const BANNED_MATH: Array<[string, RegExp]> = [
    ...["sin", "cos", "tan", "atan2", "pow", "sqrt", "exp", "log"].map((fn): [string, RegExp] => [`Math.${fn}`, new RegExp(`\\bMath\\.${fn}\\b`)]),
    ["**", /(?<![/*])\*\*(?![/*])/],
  ];
  // Explicit and tiny: file (relative to packages/) -> banned labels it may use, and why.
  const MATH_ALLOW: Record<string, string[]> = {};
  const simFiles = srcFiles.filter((f) => SIM_PACKAGES.some((p) => rel(f).startsWith(`${p}/`)));

  it("scans every sim package", () => {
    for (const p of SIM_PACKAGES) expect(simFiles.some((f) => rel(f).startsWith(`${p}/`))).toBe(true);
  });

  for (const [label, re] of BANNED_MATH) {
    it(`no ${label} in sim packages`, () => {
      const hits: string[] = [];
      for (const f of simFiles) {
        if (MATH_ALLOW[rel(f)]?.includes(label)) continue;
        readFileSync(f, "utf8")
          .split("\n")
          .forEach((line, i) => {
            if (re.test(line.replace(/\/\/.*$/, ""))) hits.push(`${rel(f)}:${i + 1}: ${line.trim()}`);
          });
      }
      expect(hits).toEqual([]);
    });
  }

  it("the math scan catches what it should", () => {
    for (const [label, re] of BANNED_MATH) {
      const sample = label === "**" ? "const a = b ** 2;" : `const a = ${label}(x);`;
      expect(re.test(sample), label).toBe(true);
    }
    const star = BANNED_MATH.find(([l]) => l === "**")![1];
    expect(star.test("/** doc */")).toBe(false);
    expect(star.test("a * b")).toBe(false);
  });

  it("scans a non-trivial number of source files", () => {
    expect(srcFiles.length).toBeGreaterThan(15);
  });

  for (const [label, re] of BANNED) {
    it(`no ${label} in packages/*/src`, () => {
      const hits: string[] = [];
      for (const f of srcFiles) {
        if (ALLOW[rel(f)]?.includes(label)) continue;
        readFileSync(f, "utf8")
          .split("\n")
          .forEach((line, i) => {
            if (re.test(line)) hits.push(`${rel(f)}:${i + 1}: ${line.trim()}`);
          });
      }
      expect(hits).toEqual([]);
    });
  }
});
