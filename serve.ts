// EMBERFORGE — serve.ts
// A tiny static server for game/ (Node 22, standard library only), so the
// entry can be played locally without a build step:
//   node serve.ts            -> http://localhost:8080
//   node serve.ts --port 8090
// Development convenience only, not part of the graded entry.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('./game', import.meta.url)));
const args = process.argv.slice(2);
const portIndex = args.indexOf('--port');
const requested = portIndex === -1 ? (parseInt(process.env.PORT || '8080', 10) || 8080) : Number(args[portIndex + 1]);
const port = Number.isInteger(requested) && requested > 0 && requested < 65536 ? requested : 8080;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};

createServer((request, response) => {
  const urlPath = decodeURIComponent((request.url ?? '/').split('?')[0]);
  const safe = normalize(join(root, urlPath)).replace(/\\/g, '/');
  if (!safe.startsWith(root + sep) && safe !== root) {
    response.writeHead(403);
    response.end('forbidden');
    return;
  }
  let path = safe === root ? join(root, 'index.html') : safe;
  let st;
  try {
    st = statSync(path);
  } catch {
    response.writeHead(404);
    response.end('not found');
    return;
  }
  if (st.isDirectory()) path = join(path, 'index.html');
  response.writeHead(200, { 'content-type': MIME[extname(path)] ?? 'application/octet-stream' });
  createReadStream(path).pipe(response);
}).listen(port, '127.0.0.1', () => {
  console.log(`EMBERFORGE at http://localhost:${port}`);
});
