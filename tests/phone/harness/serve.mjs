// Sinov sahifasini yig'ib, 127.0.0.1 da beradi (mikrofon faqat xavfsiz manzilda ishlaydi: localhost shunday hisoblanadi).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildHarness} from './build.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4178);
await buildHarness();
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png'};
http.createServer((req, res) => {
  const u = new URL(req.url || '/', 'http://x');
  const rel = u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
  // Toza'ning statik fayllari (shriftlar): overlay/public/assets — ilovadagidek /assets/... manzilida
  const pub = path.resolve(here, '../../../overlay/public');
  const baseDir = rel.startsWith('assets/') ? pub : here;
  const file = path.join(baseDir, rel);
  if(!file.startsWith(baseDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store'});
  fs.createReadStream(file).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`toza sinov sahifasi: http://127.0.0.1:${PORT}/`));
