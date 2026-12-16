import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const PORT = Number(process.env.PORT) || 8812;
const root = path.dirname(fileURLToPath(import.meta.url));
// The page loads the tiny director model from ../../distill (outside this folder); only that one folder is exposed.
const distill = path.resolve(root, '../../distill');
const types = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.gltf':'model/gltf+json','.glb':'model/gltf-binary','.bin':'application/octet-stream','.png':'image/png','.jpg':'image/jpeg','.txt':'text/plain'};

http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  let base = root, rel = p;
  if (p.startsWith('/distill/')) { base = distill; rel = p.slice('/distill'.length); }
  const f = path.join(base, rel);
  if (!f.startsWith(base + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(f, (err, buf) => {
    if (err) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, {'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store'});
    res.end(buf);
  });
}).listen(PORT, '127.0.0.1', () => console.log(`http://127.0.0.1:${PORT}/`));
