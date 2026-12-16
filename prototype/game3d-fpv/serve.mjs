import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const PORT = Number(process.env.PORT) || 8813;
const proto = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Only these folders are exposed; assets and three.js are shared with game3d instead of being copied.
const mounts = {
  '/game3d-fpv/': path.join(proto, 'game3d-fpv'),
  '/game3d/assets/': path.join(proto, 'game3d/assets'),
  '/game3d/vendor/': path.join(proto, 'game3d/vendor'),
  '/distill/': path.resolve(proto, '../distill'),
};
const types = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.gltf':'model/gltf+json','.glb':'model/gltf-binary','.bin':'application/octet-stream','.png':'image/png','.jpg':'image/jpeg','.txt':'text/plain'};

http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') { res.writeHead(302, {Location: '/game3d-fpv/'}).end(); return; }
  if (p.endsWith('/')) p += 'index.html';
  const m = Object.keys(mounts).find(k => p.startsWith(k));
  if (!m) { res.writeHead(404).end('not found'); return; }
  const base = mounts[m], f = path.join(base, p.slice(m.length));
  if (!f.startsWith(base + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(f, (err, buf) => {
    if (err) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, {'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store'});
    res.end(buf);
  });
}).listen(PORT, '127.0.0.1', () => console.log(`http://127.0.0.1:${PORT}/game3d-fpv/`));
