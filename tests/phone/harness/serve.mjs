// Sinov sahifasini yig'ib, 127.0.0.1 da beradi (mikrofon faqat xavfsiz manzilda ishlaydi: localhost shunday hisoblanadi).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildHarness} from './build.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4178);
await buildHarness();
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json'};
http.createServer((req, res) => {
  const u = new URL(req.url || '/', 'http://x');
  const rel = u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
  const file = path.join(here, rel);
  if(!file.startsWith(here) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store'});
  fs.createReadStream(file).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`toza sinov sahifasi: http://127.0.0.1:${PORT}/`));
