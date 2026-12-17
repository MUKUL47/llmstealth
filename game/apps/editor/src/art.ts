import { artPackFrom, type ArtPack, type IconDrawer } from "@llmstealth/render-canvas2d";

// The art pack lives outside the game folder and is not copied: Vite bundles it from packs/art, so every page always
// shows the approved pack. symbol.js is UMD with no ES export, so the dev server cannot import it as a module (the
// page died at link time); it is taken as text and run with a CommonJS `module`, the same in dev and in the build.
const symbolSrc = import.meta.glob("../../../../packs/art/symbol.js", { eager: true, query: "?raw", import: "default" });
const tokensMod = import.meta.glob("../../../../packs/art/tokens.json", { eager: true, import: "default" });
const statesMod = import.meta.glob("../../../../packs/art/states.json", { eager: true, import: "default" });
const manifestMod = import.meta.glob("../../../../packs/art/manifest.json", { eager: true, import: "default" });
const iconMods = import.meta.glob("../../../../packs/art/icons/*.json", { eager: true, import: "default" });

const first = (o: Record<string, unknown>): unknown => Object.values(o)[0];

export function loadArtPack(): ArtPack {
  const src = first(symbolSrc);
  let drawer: IconDrawer | undefined;
  if (typeof src === "string") {
    const mod = { exports: {} as unknown };
    new Function("module", "exports", src)(mod, mod.exports);
    drawer = mod.exports as IconDrawer;
  }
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
