import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const ART = '/tmp/tv-art';
const library = JSON.parse(gunzipSync(readFileSync(new URL('./library.json.gz', import.meta.url))).toString());
const art = readdirSync(ART);
const movies: any[] = library['/movies?view=card'];
const byId = new Map(movies.map((m) => [m.id, m]));
const sampleKey = Object.keys(library).find((k) => /^\/items\/[^/]+$/.test(k))!;
const sample = library[sampleKey];
const suggest = { id: 'ai:suggest', title: 'Suggestions', layout: 'rail', items: movies.filter((m) => m.metadata?.posterUrl).slice(0, 14).map((item) => ({ type: 'movie', item: { ...sample, ...item } })) };
const byPath = new Map(Object.entries(library).map(([k, v]) => [k.split('?')[0], v]));
const seen = new Set<string>();

const json = (value: unknown, status = 200) => Response.json(value, { status });

function picture(url: URL): Response {
  const wide = Number(url.searchParams.get('w') ?? 780) > 900;
  const fit = art.filter((n) => n.startsWith(wide ? 'wide-1280' : 'poster-342'));
  return new Response(Bun.file(`${ART}/${fit[Bun.hash.crc32(url.pathname) % fit.length]}`), {
    headers: { 'cache-control': 'public, max-age=31536000, immutable' },
  });
}

Bun.serve({
  port: Number(process.env.PORT ?? 4040),
  hostname: '0.0.0.0',
  fetch(request, server) {
    const url = new URL(request.url);
    if (request.headers.get('upgrade')) {
      return server.upgrade(request) ? undefined : new Response(null, { status: 400 });
    }
    const path = url.pathname.replace(/^\/api/, '');
    if (/images\/|art\/|\/poster$|\/backdrop$/.test(path)) return picture(url);
    if (path === '/auth/login' || path === '/auth/token') return json({ ...library.session, token: 'lab', mediaTicket: 'lab' });
    if (path === '/auth/me' || path === '/me') return json(library.session.user);
    const [, kind, id, rest] = path.split('/');
    if (kind === 'items' && byId.has(id)) {
      if (!rest) return json({ ...sample, ...byId.get(id), metadata: { ...sample.metadata, ...byId.get(id).metadata } });
      if (rest === 'ai-suggest') return json(suggest);
    }
    const found = request.method === 'GET' ? byPath.get(path) : undefined;
    if (found !== undefined) return json(found);
    const key = `${request.method} ${path}`;
    if (!seen.has(key)) { seen.add(key); console.log('missed', key); }
    return request.method === 'GET' ? json(null, 404) : json({});
  },
  websocket: { message() {} },
});
