import { deflateSync } from 'node:zlib';
const NOTES = ['Parce que vous avez aim\u00e9 Ghosts', 'Nouveau cette semaine', null, 'Un film court pour ce soir', 'Dans votre liste depuis mars'];
interface Row { id: string; title: string; layout: string; items: { item?: { id: string }; show?: { id: string } }[]; notes?: Record<string, string> }
const picked = (rows: Row[]) => {
  const films = rows.find((row) => row.id === 'recent');
  if (films === undefined) return rows;
  const notes = films.items.flatMap(({ item, show }, index) => { const note = NOTES[index % NOTES.length]; return note ? [[item?.id ?? show?.id, note]] : []; });
  const row = { ...films, id: 'for-you', title: 'Pour vous', layout: 'stage', notes: Object.fromEntries(notes) };
  return [...rows.filter(({ id, layout }) => layout === 'hero' && id !== 'for-you'), row, ...rows.filter((other) => other.layout !== 'hero' && other !== films && other.id !== 'for-you')];
};
const upstream = 'http://127.0.0.1:4140';
let art = process.env.ART ?? 'real';
const places = new Map<string, number>();
const noteHues = (rows: Row[]) => {
  const films = rows.find(({ id }) => id === 'for-you');
  films?.items.forEach((item, index) => { for (const [path] of JSON.stringify(item).matchAll(/\/api\/images\/[^"?\\]+/g)) places.set(path, index); });
  return rows;
};
const chunk = (kind: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(kind), data]);
  const size = Buffer.alloc(4), sum = Buffer.alloc(4);
  size.writeUInt32BE(data.length); sum.writeUInt32BE(Bun.hash.crc32(body));
  return Buffer.concat([size, body, sum]);
};
const plain = (index: number) => {
  const hue = (index * 137.5) % 360;
  const part = (n: number) => { const k = (n + hue / 30) % 12; return Math.round(255 * (0.5 - 0.45 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(300, 0); head.writeUInt32BE(450, 4); head[8] = 8; head[9] = 2;
  const line = Buffer.concat([Buffer.from([0]), ...Array.from({ length: 300 }, () => Buffer.from([part(0), part(8), part(4)]))]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: 450 }, () => line)))), chunk('IEND', Buffer.alloc(0))]);
};
const asked = new Set<string>();
Bun.serve({
  port: 4144,
  idleTimeout: 60,
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/__art/')) { art = url.pathname.split('/')[2] ?? 'real'; return new Response(art); }
    if (url.pathname === '/__asked') return new Response([...asked].join('\n'));
    if (url.pathname.startsWith('/api/images/')) {
      if (/\.png$/.test(url.pathname)) asked.add(url.pathname + url.search);
      else if (art === 'hues') {
        const index = places.get(url.pathname);
        if (index !== undefined) return new Response(plain(index), { headers: { 'content-type': 'image/png' } });
      } else if (art !== 'real') return new Response(Bun.file(`${import.meta.dir}/${art}.png`));
    }
    const headers = new Headers(request.headers);
    headers.delete('host'); headers.delete('accept-encoding');
    const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
    const answer = await fetch(upstream + url.pathname + url.search, { method: request.method, headers, body });
    if (!/json/.test(answer.headers.get('content-type') ?? '')) return answer;
    const text = (await answer.text()).replaceAll('"newLayouts":false', '"newLayouts":true').replaceAll('"newTitlePages":false', '"newTitlePages":true');
    if (url.pathname === '/api/home' && url.search.includes('stage')) return Response.json(noteHues(picked(JSON.parse(text))));
    return new Response(text, { status: answer.status, headers: { 'content-type': 'application/json' } });
  },
});
