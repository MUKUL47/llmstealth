import { resolveDrawOrder, type LayerId } from "./layers.js";

// Only the token groups a renderer reads so far are typed; later lessons type light, floors, emissive and hud as
// they start using them. The raw object keeps every field.
export interface ArtTokens {
  version: number;
  colors: Record<string, string>;
  lines: Record<string, number>;
  glow: { global: number; maxBlur: number; levels: Record<string, number> };
  light: { pool: number } & Record<string, unknown>;
  font: string;
  scale: {
    tilePx: number;
    wall: { thickness: number; endExtend: number };
    player: { collisionRadius: number };
    npc: { collisionRadius: number };
  } & Record<string, unknown>;
  floors: FloorTokens;
  structure: StructureTokens;
  label: { size: number; color: string; case: "upper" | "asis"; inset: [number, number] };
  draw: { order: string[]; overLightTag: string; overLightAlpha: number };
  [group: string]: unknown;
}

// Texture presets: alphas are the texture contrast over the room tint; sizes are texture px at floors.texPxPerTile.
export interface CarpetPreset { repeatTiles: number; specks: number; speckAlpha: [number, number]; speckMaxW: number; weaveStepPx: number; weaveAlpha: number; seed: number }
export interface TilePreset { repeatTiles: number; cellsPerTile: number; lineAlpha: number; lineWidthPx: number; seed: number }
export interface RaisedPreset { repeatTiles: number; cellsPerTile: number; lineAlpha: number; lineWidthPx: number; boltAlpha: number; boltPx: number; boltInsetPx: number; seed: number }
export interface ConcretePreset { repeatTiles: number; blotches: number; blotchR: [number, number]; blotchAlpha: [number, number]; pits: number; pitAlpha: [number, number]; crackAlpha: number; seed: number }

export interface FloorTokens {
  texPxPerTile: number;
  // Room kind (zones[].kind) to preset name.
  byRoom: Record<string, string>;
  carpet?: CarpetPreset;
  tile?: TilePreset;
  raised?: RaisedPreset;
  concrete?: ConcretePreset;
  [preset: string]: unknown;
}

export interface StructureTokens {
  edge: { fill: string; core: string; coreInset: number; coreAlpha: number; bleed: number };
  block: { fill: string; rim: string; rimWidth: number; rimAlpha: number };
  door: { icon: string; lockedIcon: string; leafLength: number; leafLine: string; hinge: string; arcAlpha: number; arcDash: [number, number]; openLeafBlocksLight: boolean };
}

export interface IconBody {
  solid: boolean;
  blocksSight: boolean;
  box?: [number, number];
  base?: [number, number];
}

export interface ManifestEntry {
  id: string;
  label: string;
  category: string;
  tags: string[];
  size: [number, number];
  body?: IconBody;
  file: string;
}

export interface ArtManifest {
  version: number;
  icons: ManifestEntry[];
}

// prims are drawn by the pack's own drawer (packs/art/symbol.js); the renderer only passes them through.
export interface IconDef {
  id: string;
  label: string;
  category: string;
  tags: string[];
  size: [number, number];
  role?: string;
  prims: unknown[];
  // Alternative looks of the same body; ArtSymbol.pickVariant chooses one per entity.
  variants?: { prims: unknown[] }[];
  states?: Record<string, unknown[]>;
}

export interface IconDrawOpts {
  x: number;
  y: number;
  // Radians, unlike EntityView.rot. For a figure this is the torso; headRot turns its "head" prims.
  rot?: number;
  headRot?: number;
  state?: string;
  alpha?: number;
  variant?: number;
  entityId?: number;
}

// ctx is whatever the renderer draws with; the canvas-2D drawer expects a CanvasRenderingContext2D in tile units.
export interface IconDrawer {
  drawIcon(ctx: unknown, icon: IconDef, pack: { tokens: ArtTokens; states: Record<string, unknown> }, opts: IconDrawOpts): void;
  // 0 = base prims, k = icon.variants[k - 1].
  pickVariant?(icon: IconDef, variant: number | undefined, entityId: number | undefined): number;
  // Soft-cone profiles over tokens.cone.
  coneRadial?(cone: unknown, u: number): number;
  coneAngular?(cone: unknown, a: number, half: number): number;
}

export interface ArtPack {
  readonly id: string;
  readonly tokens: ArtTokens;
  readonly states: Record<string, unknown>;
  readonly manifest: ArtManifest;
  readonly icons: ReadonlyMap<string, IconDef>;
  readonly entries: ReadonlyMap<string, ManifestEntry>;
  readonly order: readonly LayerId[];
  readonly drawer?: IconDrawer;
}

// What a loader hands over: Vite globs in the browser, fs reads in tests. Both end here so the checks are shared.
export interface ArtPackFiles {
  id: string;
  tokens: unknown;
  states: unknown;
  manifest: unknown;
  icons: unknown[];
  drawer?: IconDrawer;
}

export type ArtPackResult = { ok: true; pack: ArtPack } | { ok: false; errors: string[] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function artPackFrom(files: ArtPackFiles): ArtPackResult {
  const errors: string[] = [];
  const t = files.tokens;
  if (!isObj(t)) return { ok: false, errors: ["tokens: not an object"] };
  // v3 and v4 only added groups (materials, detect, palettes, peek, camera lean, structure.void); v2 groups are unchanged.
  if (t.version !== 2 && t.version !== 3 && t.version !== 4) errors.push(`tokens: version ${String(t.version)}, renderer v2 reads 2 to 4`);
  for (const g of ["colors", "lines", "glow", "light", "scale", "floors", "structure", "label", "draw"]) if (!isObj(t[g])) errors.push(`tokens: group "${g}" missing`);
  if (typeof t.font !== "string") errors.push("tokens: font missing");
  if (errors.length) return { ok: false, errors };
  const tokens = t as unknown as ArtTokens;

  const draw = resolveDrawOrder(Array.isArray(tokens.draw.order) ? tokens.draw.order : []);
  if (!draw.ok) errors.push(...draw.errors);

  const m = files.manifest;
  if (!isObj(m) || !Array.isArray(m.icons)) return { ok: false, errors: [...errors, "manifest: icons list missing"] };
  const manifest = m as unknown as ArtManifest;

  const icons = new Map<string, IconDef>();
  for (const raw of files.icons) {
    const i = raw as IconDef;
    if (!isObj(raw) || typeof i.id !== "string" || !Array.isArray(i.prims)) errors.push(`icon: bad file ${JSON.stringify(raw).slice(0, 60)}`);
    else icons.set(i.id, i);
  }
  const entries = new Map<string, ManifestEntry>();
  for (const e of manifest.icons) {
    if (entries.has(e.id)) errors.push(`manifest: icon "${e.id}" listed twice`);
    if (!icons.has(e.id)) errors.push(`manifest: icon "${e.id}" has no icon file`);
    entries.set(e.id, e);
  }
  for (const id of icons.keys()) if (!entries.has(id)) errors.push(`icon "${id}" is not in the manifest`);

  if (errors.length || !draw.ok) return { ok: false, errors };
  const states = isObj(files.states) ? files.states : {};
  return { ok: true, pack: { id: files.id, tokens, states, manifest, icons, entries, order: draw.order, ...(files.drawer ? { drawer: files.drawer } : {}) } };
}

export const tokenColor = (art: ArtPack, key: string): string => art.tokens.colors[key] ?? "#ff00ff";
