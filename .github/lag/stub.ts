import { appendFileSync, copyFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const OUT = process.env.LAG_OUT ?? '/tmp/lag-out';
const ART = process.env.LAG_ART ?? '/tmp/lag-art';
const PROFILE = process.env.LAG_PROFILE === '1';
const library: Record<string, unknown> = JSON.parse(
  gunzipSync(readFileSync(new URL('./library.json.gz', import.meta.url))).toString(),
);
const answers = new Map(Object.entries(library).map(([path, value]) => [path, JSON.stringify(value)]));
const byPath = new Map([...answers].map(([path, text]) => [path.split('?')[0], text]));
const movies = library['/movies?view=card'] as { id: string }[];
const shows = library['/shows?view=card'] as { id: string }[];
const art = existsSync(ART) ? readdirSync(ART) : [];
const missed = new Map<string, number>();

const json = (text: string, status = 200) =>
  new Response(text, { status, headers: { 'content-type': 'application/json' } });

function normal(url: URL): string {
  const query = new URLSearchParams(url.search);
  for (const noise of ['t', 'day', 'sort', 'limit', 'offset']) query.delete(noise);
  const text = decodeURIComponent([...query].sort().map(([k, v]) => `${k}=${v}`).join('&'));
  return url.pathname.replace(/^\/api/, '') + (text ? `?${text}` : '');
}
const sorted = new Map([...answers].map(([path, text]) => [normal(new URL(`http://x/api${path}`)), text]));

function picture(url: URL): Response {
  const want = Number(url.searchParams.get('w') ?? 780);
  const wide = want > 900;
  const kind = wide ? 'wide-' : 'poster-';
  const fit = art.filter((name) => name.startsWith(kind));
  const widths = [...new Set(fit.map((name) => Number(name.split('-')[1])))].sort((a, b) => a - b);
  const width = widths.find((each) => each >= want) ?? widths.at(-1);
  const same = fit.filter((name) => name.split('-')[1] === String(width));
  const pick = same[Bun.hash.crc32(url.pathname) % same.length];
  return new Response(Bun.file(`${ART}/${pick}`), {
    headers: { 'cache-control': 'public, max-age=31536000, immutable' },
  });
}

async function lab(url: URL, request: Request): Promise<Response> {
  const [, , verb, name] = url.pathname.split('/');
  if (verb === 'plan') {
    return json(JSON.stringify({ movies: movies.map((m) => m.id), shows: shows.map((s) => s.id), profile: PROFILE, patient: process.env.LAG_PATIENT === '1' }));
  }
  if (verb === 'sample') {
    const pid = Bun.spawnSync(['pgrep', '-nx', 'KROMA']).stdout.toString().trim().split('\n')[0];
    Bun.spawn(['sample', pid, '70', '1', '-mayDie', '-file', `${OUT}/${name}.sample.txt`]);
    return json('{}');
  }
  const body = await request.json();
  if (verb === 'shot' && process.env.LAG_ADB) {
    const picture = await new Response(Bun.spawn(['adb', 'exec-out', 'screencap', '-p']).stdout).arrayBuffer();
    await Bun.write(`${OUT}/${name}.png`, picture);
    return json('{}');
  }
  if (verb === 'shot') {
    await Bun.spawn(['xcrun', 'simctl', 'io', process.env.LAG_DEVICE ?? 'booted', 'screenshot', `${OUT}/${name}.png`]).exited;
    return json('{}');
  }
  if (verb === 'profile') {
    copyFileSync(String(body.path).replace('file://', ''), `${OUT}/${name}.cpuprofile.json`);
  } else {
    appendFileSync(`${OUT}/${verb}.jsonl`, `${JSON.stringify(body)}\n`);
  }
  return json('{}');
}

Bun.serve({
  port: Number(process.env.LAG_PORT ?? 4040),
  idleTimeout: 240,
  hostname: '0.0.0.0',
  async fetch(request, server) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/lab/')) {
      return lab(url, request);
    }
    if (request.headers.get('upgrade')) {
      return server.upgrade(request) ? undefined : new Response(null, { status: 400 });
    }
    await Bun.sleep(8);
    if (url.pathname.includes('/images/') || url.pathname.includes('/art/')) {
      return picture(url);
    }
    if (url.pathname === '/api/auth/login' || url.pathname === '/api/auth/token') {
      return json(JSON.stringify(library.session));
    }
    const path = normal(url);
    if (request.method === 'GET' && url.pathname === '/api/my-list') {
      return json('[]');
    }
    if (request.method === 'GET' && url.pathname === '/api/notifications') {
      return json('{"notifications":[],"unread":0,"unseen":0}');
    }
    const found = request.method === 'GET' ? (sorted.get(path) ?? byPath.get(path.split('?')[0])) : undefined;
    if (found) {
      return json(found);
    }
    const key = `${request.method} ${path}`;
    if (!missed.has(key)) {
      appendFileSync(`${OUT}/missed.txt`, `${key}\n`);
    }
    missed.set(key, 1);
    return request.method === 'GET' ? json('null', 404) : json('{}');
  },
  websocket: { message() {} },
});
