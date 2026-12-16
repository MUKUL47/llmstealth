// Copies sounds.json into preview.html's embedded block, so the page also works opened straight from disk.
import { readFileSync, writeFileSync } from "node:fs";
const dir = new URL(".", import.meta.url);
const data = JSON.stringify(JSON.parse(readFileSync(new URL("sounds.json", dir), "utf8")));
const page = readFileSync(new URL("preview.html", dir), "utf8");
const re = /(<script type="application\/json" id="embedded">\n)[\s\S]*?(\n<\/script>)/;
if (!re.test(page)) throw new Error("embedded block not found");
writeFileSync(new URL("preview.html", dir), page.replace(re, (_, a, b) => a + data.replaceAll("</", "<\\/") + b));
console.log("embedded", data.length, "bytes");
