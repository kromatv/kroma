import http2 from 'node:http2';
import fs from 'node:fs';
const SIZE = 6_000_000, PACE = 2_000_000, block = Buffer.alloc(32768, 7);
let ids = 0;
const server = http2.createSecureServer({ key: fs.readFileSync('key.pem'), cert: fs.readFileSync('cert.pem'), allowHTTP1: true });
server.on('session', (s) => { s.id = ++ids; s.open = new Set(); s.on('close', () => console.log(`  conn ${s.id} closed`)); s.pump = setInterval(() => {
  const each = PACE / 50 / Math.max(1, s.open.size);
  for (const one of s.open) one(each); }, 20); s.on('close', () => clearInterval(s.pump)); });
server.on('secureConnection', (t) => { t.id = ++ids; });
server.on('request', (req, res) => {
  const url = new URL(req.url, 'https://x'); const s = req.stream?.session; const conn = s ?? req.socket;
  const at = Number(/bytes=(\d+)-/.exec(req.headers.range ?? '')?.[1] ?? 0);
  console.log(`  ${url.searchParams.get('case')} lane ${url.searchParams.get('lane')} h${req.httpVersion} conn ${conn.id} from ${at} if-range ${req.headers['if-range'] ?? '-'} range ${req.headers.range ?? '-'} auth ${req.headers.authorization ?? '-'} t ${(performance.now() / 1000).toFixed(2)}`);
  const how = url.searchParams.get('how') ?? '';
  if (s && how.includes('goaway') && !s.told) { s.told = true; s.goaway(0, 2 ** 31 - 1); }
  if (s && how.includes('refuse') && s.lanes) { console.log('    refused'); return req.stream.close(7); }
  if (s && how.includes('old')) { console.log('    http/1.1 required'); return req.stream.close(13); }
  if (s) s.lanes = (s.lanes ?? 0) + 1;
  const open = how.includes('open');
  const head = { 'content-type': 'video/mp4', etag: '"one"', 'accept-ranges': 'bytes' };
  if (!open) head['content-length'] = SIZE - at;
  if (at) head['content-range'] = how.includes('star') ? `bytes ${at}-${2 ** 40}/*` : how.includes('huge') ? `bytes ${at}-${2 ** 40 - 1}/${2 ** 40}` : how.includes('odd') ? `bytes ${at}-/*` : `bytes ${at}-${SIZE - 1}/${SIZE}`;
  res.writeHead(at ? 206 : 200, head);
  let sent = at;
  const give = (n) => { let left = Math.min(n, SIZE - sent); while (left > 0) { const k = Math.min(left, block.length); res.write(block.subarray(0, k)); sent += k; left -= k; } if (sent >= SIZE) { res.end(); stop(); } };
  let timer; const stop = () => { s?.open.delete(give); clearInterval(timer); };
  if (s) s.open.add(give); else timer = setInterval(() => give(PACE / 50), 20);
  res.on('close', stop);
});
server.on('sessionError', (e) => console.log('  sessionError', e.message));
server.listen(8443, '127.0.0.1', () => console.log('up'));
