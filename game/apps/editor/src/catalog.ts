import { assetFiles } from "@llmstealth/content-base";
import { loadAssets, type AssetLookup, type AssetRegistry, type ResolvedAsset } from "@llmstealth/schema";

export interface PaletteItem {
  id: string;
  label: string;
  group: string;
  order: number;
  asset: ResolvedAsset;
}

// Component field defaults live in the gameplay plugins, which the editor does not load, so any "component.field"
// on a component the asset has is accepted; the game's own load still checks the field names.
class ComponentKeys extends Set<string> {
  constructor(private readonly comps: ReadonlySet<string>) {
    super();
  }
  override has(k: string): boolean {
    return this.comps.has(k.split(".")[0] ?? "");
  }
}

export interface Catalog {
  registry: AssetRegistry;
  palette: PaletteItem[];
  get(id: string): ResolvedAsset | undefined;
  lookup: AssetLookup;
}

export function loadCatalog(files: Readonly<Record<string, unknown>> = assetFiles): Catalog {
  // No component check: the component types are not installed here, and the game validates them on load.
  const res = loadAssets(files, () => []);
  if (!res.ok) throw new Error(`asset catalog:\n${res.errors.join("\n")}`);
  const registry = res.registry;
  const palette: PaletteItem[] = [];
  for (const id of registry.ids()) {
    const a = registry.get(id)!;
    if (!a.editor.placeable || !a.editor.palette) continue;
    palette.push({ id, label: a.label, group: a.editor.palette.group, order: a.editor.palette.order ?? 0, asset: a });
  }
  palette.sort((a, b) => a.group.localeCompare(b.group) || a.order - b.order || a.label.localeCompare(b.label));
  const lookup: AssetLookup = (id) => {
    const a = registry.get(id);
    if (!a) return undefined;
    return {
      overrideKeys: new ComponentKeys(new Set(Object.keys(a.components))),
      placeable: a.editor.placeable,
      editor: { snap: a.editor.snap, footprint: a.editor.footprint },
    };
  };
  return { registry, palette, get: (id) => registry.get(id), lookup };
}
