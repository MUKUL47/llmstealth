import { artPackFrom, type ArtPack, type IconDrawer } from "@llmstealth/render-canvas2d";

// The art pack lives outside the game folder and is not copied: Vite bundles it from packs/art, so every page always
// shows the approved pack. symbol.js is UMD: the production bundle exposes it as the default export (module.exports),
// while the dev server runs it as a plain script that sets self.ArtSymbol.
const symbolMod = import.meta.glob("../../../../packs/art/symbol.js", { eager: true, import: "default" });
const tokensMod = import.meta.glob("../../../../packs/art/tokens.json", { eager: true, import: "default" });
const statesMod = import.meta.glob("../../../../packs/art/states.json", { eager: true, import: "default" });
const manifestMod = import.meta.glob("../../../../packs/art/manifest.json", { eager: true, import: "default" });
const iconMods = import.meta.glob("../../../../packs/art/icons/*.json", { eager: true, import: "default" });

const first = (o: Record<string, unknown>): unknown => Object.values(o)[0];

export function loadArtPack(): ArtPack {
  const drawer = (first(symbolMod) ?? (self as unknown as { ArtSymbol?: IconDrawer }).ArtSymbol) as IconDrawer | undefined;
  const res = artPackFrom({
    id: "packs/art",
    tokens: first(tokensMod),
    states: first(statesMod),
    manifest: first(manifestMod),
    icons: Object.values(iconMods),
    ...(drawer ? { drawer } : {}),
  });
  if (!res.ok) throw new Error(`art pack:\n${res.errors.join("\n")}`);
  return res.pack;
}
