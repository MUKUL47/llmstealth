// Copies sounds.json into preview.html's embedded block, so the page also works opened straight from disk, and
// bundles the game's own audio engine (game/packages/audio/dist, build it first with `tsc -b`) into the page's
// engine block, so the scene presets play exactly what the game plays.
import { readFileSync, writeFileSync } from "node:fs";
const dir = new URL(".", import.meta.url);
const data = JSON.stringify(JSON.parse(readFileSync(new URL("sounds.json", dir), "utf8")));
let page = readFileSync(new URL("preview.html", dir), "utf8");
const re = /(<script type="application\/json" id="embedded">\n)[\s\S]*?(\n<\/script>)/;
if (!re.test(page)) throw new Error("embedded block not found");
page = page.replace(re, (_, a, b) => a + data.replaceAll("</", "<\\/") + b);

// Dependency order; every import in these files is relative, so stripping imports and exports leaves one scope.
const files = ["mapping", "spatial", "voices", "synth", "director", "webaudio", "create"];
const names = [];
const body = files
  .map((f) => readFileSync(new URL(`../../game/packages/audio/dist/${f}.js`, dir), "utf8"))
  .map((src) =>
    src
      .split("\n")
      .filter((l) => !/^import .* from "\.\/.*";$/.test(l) && !l.startsWith("//# sourceMappingURL"))
      .map((l) => l.replace(/^export (const|let|function|class) (\w+)/, (_, kw, name) => (names.push(name), `${kw} ${name}`)))
      .join("\n"),
  )
  .join("\n");
if (/^\s*(import|export) /m.test(body)) throw new Error("an import or export the bundler does not handle");
const engine = `window.GameAudioEngine = (() => {\n${body}\nreturn { ${names.join(", ")} };\n})();`;
const reEngine = /(<script id="engine">\n)[\s\S]*?(\n<\/script>)/;
if (!reEngine.test(page)) throw new Error("engine block not found");
page = page.replace(reEngine, (_, a, b) => a + engine.replaceAll("</", "<\\/") + b);
writeFileSync(new URL("preview.html", dir), page);
console.log("embedded", data.length, "bytes of sounds and", engine.length, "bytes of engine (", names.length, "exports )");
