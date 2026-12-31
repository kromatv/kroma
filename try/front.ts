const upstream = 'http://127.0.0.1:4140';
const here = '/tmp/slides';
let state = 'plain';
const opened = new Map<string, string>();

const kept = async () => (await Bun.file(`${here}/held.json`).json()) as { held: Record<string, string>; token: string; films: string[] };

async function began(yes: boolean): Promise<number> {
  const { token, films } = await kept();
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const body = JSON.stringify({ positionMs: 1_800_000, durationMs: 5_400_000 });
  const answers = await Promise.all(
    films.map((id) => fetch(`${upstream}/api/progress/${id}`, yes ? { method: 'PUT', headers, body } : { method: 'DELETE', headers })),
  );
  return answers[0]?.status ?? 0;
}

function clip(request: Request): Response {
  const file = Bun.file(`${here}/clip.mp4`);
  const asked = /bytes=(\d+)-(\d*)/.exec(request.headers.get('range') ?? '');
  const headers = { 'content-type': 'video/mp4', 'accept-ranges': 'bytes' };
  if (!asked) {
    return new Response(file, { headers });
  }
  const from = Number(asked[1]);
  const to = Math.min(asked[2] ? Number(asked[2]) : file.size - 1, file.size - 1);
  return new Response(file.slice(from, to + 1), {
    status: 206,
    headers: { ...headers, 'content-range': `bytes ${from}-${to}/${file.size}` },
  });
}

Bun.serve({
  port: 4144,
  idleTimeout: 60,
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/__held') {
      return Response.json((await kept()).held);
    }
    if (url.pathname.startsWith('/__state/')) {
      state = url.pathname.split('/')[2] ?? 'plain';
      return new Response(`${state} ${await began(state === 'resume')}`);
    }
    if (url.pathname.endsWith('/preview')) {
      return state === 'clip' ? clip(request) : new Response(null, { status: 404 });
    }
    const headers = new Headers(request.headers);
    headers.delete('host');
    headers.delete('accept-encoding');
    const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
    const answer = await fetch(upstream + url.pathname + url.search, { method: request.method, headers, body });
    if (!/json/.test(answer.headers.get('content-type') ?? '')) {
      return answer;
    }
    const on = ['newLayouts', 'newTitlePages', ...(state === 'clip' ? ['previewClips'] : [])];
    const text = on.reduce((all, flag) => all.replaceAll(`"${flag}":false`, `"${flag}":true`), await answer.text());
    if (url.pathname === '/api/home' && text.includes('"layout":"hero"')) {
      opened.set(url.search, text);
    }
    const shown = url.pathname === '/api/home' && state === 'resume' ? (opened.get(url.search) ?? text) : text;
    return new Response(shown, { status: answer.status, headers: { 'content-type': 'application/json' } });
  },
});
