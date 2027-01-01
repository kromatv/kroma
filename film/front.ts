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
let art = 'real';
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
      else if (art !== 'real') return new Response(Bun.file(`${import.meta.dir}/${art}.png`));
    }
    const headers = new Headers(request.headers);
    headers.delete('host'); headers.delete('accept-encoding');
    const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
    const answer = await fetch(upstream + url.pathname + url.search, { method: request.method, headers, body });
    if (!/json/.test(answer.headers.get('content-type') ?? '')) return answer;
    const text = (await answer.text()).replaceAll('"newLayouts":false', '"newLayouts":true').replaceAll('"newTitlePages":false', '"newTitlePages":true');
    if (url.pathname === '/api/home' && url.search.includes('stage')) return Response.json(picked(JSON.parse(text)));
    return new Response(text, { status: answer.status, headers: { 'content-type': 'application/json' } });
  },
});
