// Dev GPU/CPU timing probe for the iso view (`?perf`). It wraps the renderer's per-draw entry point and its shadow-map
// pass, so every draw is billed to a pass without touching the modules that own those objects.
//   ?perf                 overlay + window.__isoPerf.report()
//   ?perf=cpu             the same without any GPU timing (no timer queries, no finish fences): CPU rows and draw counts only
//   ?skip=hull,rim,...    drops every draw of those passes (A/B a pass's cost on the real GPU)
//   ?dpr=1                render scale override (see quality.ts)
// GPU time comes from EXT_disjoint_timer_query_webgl2; without it each pass is fenced with gl.finish(), which serialises
// the GPU and inflates totals, so read those numbers as shares, not as frame cost.

type T = any;

export const PASSES = ["shadow:moon", "shadow:torch", "shadow:lamp", "set", "chars", "hull", "rim", "overlay", "look", "mask", "outline", "post", "other"] as const;
export type PassName = (typeof PASSES)[number];

const q = typeof location !== "undefined" ? new URLSearchParams(location.search) : new URLSearchParams();
export const PERF_ON = q.has("perf") && ((import.meta as { env?: { DEV?: boolean } }).env?.DEV || q.has("isostats"));
// Loop 2 D9: separates the timer queries from the wrappers when hunting frame hitches.
const GPU_TIMING = q.get("perf") !== "cpu";
const SKIP = new Set(PERF_ON ? (q.get("skip") ?? "").split(",").filter(Boolean) : []);

const GREATER_DEPTH = 6; // THREE.GreaterDepth
const BACK_SIDE = 1; // THREE.BackSide

// Rolling mean over the last N samples.
class Avg {
  private v: number[] = [];
  constructor(private n = 60) {}
  add(x: number): void {
    this.v.push(x);
    if (this.v.length > this.n) this.v.shift();
  }
  get mean(): number {
    return this.v.length ? this.v.reduce((a, b) => a + b, 0) / this.v.length : 0;
  }
  pct(p: number): number {
    if (!this.v.length) return 0;
    const s = [...this.v].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor(p * s.length))]!;
  }
}

// Billing rules for one draw, in order. Pure, so it is testable without a GL context.
export function classifyDraw(o: { isSkinnedMesh?: boolean; isSprite?: boolean }, m: { side?: number; type?: string; depthFunc?: number; transparent?: boolean; depthTest?: boolean } | undefined, tag: string | undefined, mainScene: boolean): PassName {
  if (!mainScene) return "post";
  if (m?.depthFunc === GREATER_DEPTH) return "rim";
  if (m?.side === BACK_SIDE && m.type === "MeshNormalMaterial") return "hull";
  if (tag === "look") return "look";
  if (o.isSkinnedMesh) return "chars";
  if (tag === "overlay" || o.isSprite || m?.transparent || m?.depthTest === false) return "overlay";
  if (tag === "set") return "set";
  return "other";
}

const cpu = new Map<string, Avg>();
// Draws outside the main scene (the set post: mask, outline, FXAA) name their own pass while this is set.
let forced: PassName | null = null;
export function perfPass(p: PassName | null): void {
  forced = p;
}

let current: PerfProbe | null = null;
export function perfBill(p: PassName): void {
  current?.bill(p);
}

// CPU ms for a named stage; a no-op unless ?perf, so callers outside iso/ (the sim loop) can call it freely.
export function perfCpu(name: string, ms: number): void {
  if (!PERF_ON) return;
  let a = cpu.get(name);
  if (!a) cpu.set(name, (a = new Avg()));
  a.add(ms);
}

interface Seg {
  pass: PassName;
  q: T;
}

export class PerfProbe {
  private ctx: WebGL2RenderingContext;
  private ext: T;
  private tags = new Map<T, string>();
  private tagOf = new WeakMap<T, string | null>();
  private cur: Seg | null = null;
  private segs: Seg[] = [];
  private pending: Seg[][] = [];
  private pool: T[] = [];
  private active = false;
  private shadowCams = new Map<T, PassName>();
  private inShadow = false;
  private finishT = 0;
  private gpu = new Map<PassName, Avg>(PASSES.map((p) => [p, new Avg()]));
  private gpuTotal = new Avg();
  private draws = new Map<PassName, number>();
  private frameDraws = new Map<PassName, number>();
  private frameMs = new Avg(120);
  private lastFrame = 0;
  private el: HTMLDivElement | null = null;
  private frame = 0;
  private info: Record<string, unknown> = {};

  constructor(
    private readonly r: T,
    private readonly scene: T,
    private readonly extra: () => Record<string, unknown>,
  ) {
    this.ctx = r.getContext();
    this.ext = GPU_TIMING ? this.ctx.getExtension("EXT_disjoint_timer_query_webgl2") : null;
    const dbg = this.ctx.getExtension("WEBGL_debug_renderer_info");
    this.info.device = dbg ? this.ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : this.ctx.getParameter(this.ctx.RENDERER);
    this.info.timer = !GPU_TIMING ? "off (?perf=cpu)" : this.ext ? "EXT_disjoint_timer_query_webgl2" : "finish-fenced (inflated, shares only)";
    this.info.skip = [...SKIP];
    const rbd = r.renderBufferDirect.bind(r);
    r.renderBufferDirect = (camera: T, sc: T, geometry: T, material: T, object: T, group: T) => {
      const pass = this.inShadow ? (this.shadowCams.get(camera) ?? "shadow:lamp") : forced ?? classifyDraw(object, material, this.tag(object), sc === this.scene || sc === null);
      if (SKIP.has(pass) || (pass.startsWith("shadow") && SKIP.has("shadow"))) return;
      this.frameDraws.set(pass, (this.frameDraws.get(pass) ?? 0) + 1);
      if (this.active) this.switchTo(pass);
      rbd(camera, sc, geometry, material, object, group);
    };
    const sm = r.shadowMap;
    const smRender = sm.render.bind(sm);
    sm.render = (lights: T[], sc: T, cam: T) => {
      this.shadowCams.clear();
      for (const l of lights) this.shadowCams.set(l.shadow?.camera, l.isDirectionalLight ? "shadow:moon" : l.isSpotLight ? "shadow:torch" : "shadow:lamp");
      this.inShadow = true;
      try {
        smRender(lights, sc, cam);
      } finally {
        this.inShadow = false;
      }
    };
    (window as unknown as { __isoPerf?: unknown }).__isoPerf = { report: () => this.report(), probe: this };
    current = this;
  }

  // Bills every draw under `root` to `pass` (overlay, look, set); nearest tagged ancestor wins.
  tag(root: T, pass?: string): string | undefined {
    if (pass !== undefined) {
      this.tags.set(root, pass);
      this.tagOf = new WeakMap();
      return pass;
    }
    const hit = this.tagOf.get(root);
    if (hit !== undefined) return hit ?? undefined;
    let t: string | null = null;
    for (let p = root; p; p = p.parent) {
      const v = this.tags.get(p);
      if (v) {
        t = v;
        break;
      }
    }
    this.tagOf.set(root, t);
    return t ?? undefined;
  }

  mount(wrap: HTMLElement): void {
    const el = document.createElement("div");
    el.style.cssText = "position:absolute;right:6px;top:84px;font:11px/1.35 ui-monospace,monospace;color:#e8f0d8;background:rgba(8,10,14,.8);padding:4px 7px;border-radius:3px;pointer-events:none;white-space:pre;z-index:50";
    wrap.append(el);
    this.el = el;
  }

  // Before any GPU work of the frame.
  begin(): void {
    const now = performance.now();
    if (this.lastFrame) this.frameMs.add(now - this.lastFrame);
    this.lastFrame = now;
    this.frame++;
    this.collect();
    this.frameDraws.clear();
    this.segs = [];
    this.active = true;
    this.finishT = 0;
    if (!this.ext && GPU_TIMING) {
      this.ctx.finish();
      this.finishT = performance.now();
    }
  }

  // After the last draw of the frame.
  end(): void {
    this.close();
    this.active = false;
    for (const p of PASSES) this.draws.set(p, this.frameDraws.get(p) ?? 0);
    if (this.ext && this.segs.length) this.pending.push(this.segs);
    if (this.frame % 10 === 0) this.paint();
  }

  // Opens a pass for GPU work that is not a draw (a framebuffer blit), so its time is billed where it belongs.
  bill(pass: PassName): void {
    if (this.active) this.switchTo(pass);
  }

  private switchTo(pass: PassName): void {
    if (this.cur?.pass === pass) return;
    if (!GPU_TIMING) {
      this.cur = null;
      return;
    }
    this.close();
    if (this.ext) {
      const qy = this.pool.pop() ?? this.ctx.createQuery();
      this.ctx.beginQuery(this.ext.TIME_ELAPSED_EXT, qy);
      this.cur = { pass, q: qy };
    } else {
      this.cur = { pass, q: null };
    }
    this.segs.push(this.cur);
  }

  private close(): void {
    const c = this.cur;
    if (!c) return;
    if (this.ext) this.ctx.endQuery(this.ext.TIME_ELAPSED_EXT);
    else {
      this.ctx.finish();
      const t = performance.now();
      this.acc(c.pass, t - this.finishT);
      this.finishT = t;
    }
    this.cur = null;
  }

  private sums = new Map<PassName, number>();
  private acc(p: PassName, ms: number): void {
    this.sums.set(p, (this.sums.get(p) ?? 0) + ms);
  }

  // Reads every finished frame of queries; a disjoint (clock reset) frame is dropped whole.
  private collect(): void {
    if (!this.ext) {
      this.flushSums();
      return;
    }
    const gl = this.ctx;
    while (this.pending.length) {
      const f = this.pending[0]!;
      if (!gl.getQueryParameter(f[f.length - 1]!.q, gl.QUERY_RESULT_AVAILABLE)) break;
      this.pending.shift();
      const disjoint = gl.getParameter(this.ext.GPU_DISJOINT_EXT);
      for (const s of f) {
        if (!disjoint) this.acc(s.pass, gl.getQueryParameter(s.q, gl.QUERY_RESULT) / 1e6);
        this.pool.push(s.q);
      }
      if (!disjoint) this.flushSums();
      else this.sums.clear();
    }
    // A GPU that never answers must not grow the queue without bound.
    if (this.pending.length > 30) for (const s of this.pending.shift()!) this.pool.push(s.q);
  }

  private flushSums(): void {
    if (!this.sums.size) return;
    let total = 0;
    for (const p of PASSES) {
      const v = this.sums.get(p) ?? 0;
      this.gpu.get(p)!.add(v);
      total += v;
    }
    this.gpuTotal.add(total);
    this.sums.clear();
  }

  report(): Record<string, unknown> {
    const r2 = (x: number) => Math.round(x * 100) / 100;
    const gpu: Record<string, { ms: number; draws: number }> = {};
    for (const p of PASSES) gpu[p] = { ms: r2(this.gpu.get(p)!.mean), draws: this.draws.get(p) ?? 0 };
    const cpuOut: Record<string, number> = {};
    for (const [k, a] of cpu) cpuOut[k] = r2(a.mean);
    const ctx = this.ctx;
    return {
      ...this.info,
      url: location.search,
      dpr: { device: window.devicePixelRatio, renderer: this.r.getPixelRatio(), buffer: [ctx.drawingBufferWidth, ctx.drawingBufferHeight], css: [this.r.domElement.clientWidth, this.r.domElement.clientHeight] },
      frameMs: { mean: r2(this.frameMs.mean), p50: r2(this.frameMs.pct(0.5)), p95: r2(this.frameMs.pct(0.95)) },
      gpuTotalMs: r2(this.gpuTotal.mean),
      gpu,
      cpuMs: cpuOut,
      render: { calls: this.r.info.render.calls, triangles: this.r.info.render.triangles, programs: this.r.info.programs?.length, textures: this.r.info.memory.textures, geometries: this.r.info.memory.geometries },
      ...this.extra(),
    };
  }

  private paint(): void {
    if (!this.el) return;
    const r = this.report() as T;
    const lines = [`${String(r.device).replace(/^ANGLE \(|\)$/g, "").slice(0, 60)}`];
    lines.push(`frame ${r.frameMs.mean.toFixed(1)} ms (p95 ${r.frameMs.p95.toFixed(1)})  gpu ${r.gpuTotalMs.toFixed(2)} ms${this.ext ? "" : " fenced"}  dpr ${r.dpr.renderer} buf ${r.dpr.buffer.join("x")}`);
    for (const p of PASSES) {
      const g = r.gpu[p];
      if (g.ms > 0.005 || g.draws) lines.push(`  ${p.padEnd(13)} ${g.ms.toFixed(2).padStart(6)} ms  ${String(g.draws).padStart(4)} dr`);
    }
    lines.push("cpu " + Object.entries(r.cpuMs as Record<string, number>).map(([k, v]) => `${k} ${v.toFixed(2)}`).join("  "));
    if (SKIP.size) lines.push(`skip ${[...SKIP].join(",")}`);
    this.el.textContent = lines.join("\n");
  }
}
