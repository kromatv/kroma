import { beforeEach, describe, expect, it, vi } from 'vitest';
import door from './door';
import type { Env } from './env';
import { cookieOf } from './visitor';

const KEY = 'a key of the tests';
const PAGE = { 'sec-fetch-dest': 'document' };
const FROM_PAGE = { 'sec-fetch-site': 'same-origin', 'cf-connecting-ip': '192.0.2.1' };
const SESSION = { accessToken: 'token', user: { id: 'u' } };

const copy = {
  enter: vi.fn<(from: string) => Promise<typeof SESSION | null>>(async () => SESSION),
  fetch: vi.fn<(request: Request) => Promise<Response>>(async () => new Response('from the copy')),
  stay: vi.fn(async () => true),
  closePage: vi.fn(async () => true),
  end: vi.fn(async () => {}),
};
const copies = vi.fn<Env['COPIES']['getByName']>(() => copy);
const files = vi.fn(async (request: Request) => new Response(new URL(request.url).pathname));
const entrance = vi.fn(async () => ({ success: true }));

const env: Env = {
  COPIES: { getByName: copies },
  LEDGER: { getByName: vi.fn<Env['LEDGER']['getByName']>() },
  ASSETS: { fetch: files },
  ENTRANCE: { limit: entrance },
  PUBLIC_URL: 'https://demo.example',
  WATCH_SERVER: 'https://watch.example',
  LIMITS: { month: 1, day: 1, copies: 1, copiesEach: 1 },
  VISITOR_KEY: KEY,
};

function ask(path: string, init: RequestInit = {}) {
  return door.fetch(new Request(`https://demo.example${path}`, init), env);
}

async function placeOf(visitor: Parameters<typeof cookieOf>[0]) {
  return { cookie: (await cookieOf(visitor, KEY)).split(';')[0] ?? '' };
}

const post = (path: string, headers: Record<string, string> = {}) =>
  ask(path, { method: 'POST', headers: { ...FROM_PAGE, ...headers } });

function watchServer() {
  const server = vi.fn<(request: Request) => Promise<Response>>(async () => Response.json(SESSION));
  vi.stubGlobal('fetch', server);
  return server;
}

beforeEach(() => {
  vi.clearAllMocks();
  copy.enter.mockResolvedValue(SESSION);
});

describe('the pages', () => {
  it.each(['/', '/tv', '/web', '/admin/users?page=2'])('shows the bar at %s', async (path) => {
    const answer = await ask(path, { headers: PAGE });

    expect(await answer.text()).toBe('/');
    expect(copies).not.toHaveBeenCalled();
  });

  it.each(['/tv/', '/tv/assets/a.js', '/favicon.svg', '/_demo/assets/b.js'])(
    'has %s by itself',
    async (path) => {
      expect(await (await ask(path)).text()).toBe(path);
    },
  );

  it('lets no other site frame the demo, and no search engine list it', async () => {
    const { headers } = await ask('/', { headers: PAGE });

    expect(headers.get('content-security-policy')).toBe("frame-ancestors 'self'");
    expect(headers.get('x-robots-tag')).toBe('noindex');
  });
});

describe('coming in', () => {
  it('gives a new visitor a copy, and the cookie that leads back to it', async () => {
    const answer = await post('/_demo/enter');
    const cookie = answer.headers.get('set-cookie')?.split(';')[0] ?? '';
    await ask('/admin', { headers: { cookie } });

    expect(await answer.json()).toEqual({ isWatchOnly: false, session: SESSION });
    expect(copies.mock.calls[1]).toEqual(copies.mock.calls[0]);
    expect(copy.fetch).toHaveBeenCalledOnce();
  });

  it('sends a visitor back to the copy they had', async () => {
    await post('/_demo/enter', await placeOf({ copy: 'mine' }));

    expect(copies).toHaveBeenCalledExactlyOnceWith('mine');
  });

  it.each([
    ['there is no room', () => copy.enter.mockResolvedValue(null)],
    ['the copy does not start', () => copy.enter.mockRejectedValue(new Error('no'))],
  ])('leaves films to watch when %s', async (_, fail) => {
    fail();
    const server = watchServer();

    const answer = await post('/_demo/enter');

    expect(await answer.json()).toEqual({ isWatchOnly: true, session: SESSION });
    expect(server.mock.calls[0]?.[0].url).toBe('https://watch.example/api/auth/login');
  });

  it('takes visitors who do not say where they come from as one', async () => {
    await ask('/_demo/enter', { method: 'POST', headers: { 'sec-fetch-site': 'same-origin' } });
    await ask('/_demo/enter', { method: 'POST', headers: { 'sec-fetch-site': 'same-origin' } });

    const [first, second] = copy.enter.mock.calls;
    expect(second).toEqual(first);
    expect(second).toEqual([expect.any(String)]);
  });

  it('refuses a visitor who comes in too often', async () => {
    entrance.mockResolvedValueOnce({ success: false });

    expect((await post('/_demo/enter')).status).toBe(429);
    expect(copies).not.toHaveBeenCalled();
  });

  it('refuses another site', async () => {
    const headers = { 'sec-fetch-site': 'cross-site' };

    expect((await ask('/_demo/enter', { method: 'POST', headers })).status).toBe(404);
    expect((await ask('/_demo/enter', { headers: FROM_PAGE })).status).toBe(404);
    expect((await post('/_demo/other')).status).toBe(404);
  });
});

describe('staying and leaving', () => {
  it('tells the copy that its visitor is there, or closed the page', async () => {
    const place = await placeOf({ copy: 'mine' });

    const answer = await post('/_demo/here', place);
    const closed = await post('/_demo/closed', place);

    expect(await answer.json()).toEqual({ isOpen: true, isWatchOnly: false });
    expect(closed.status).toBe(204);
    expect(copy.stay).toHaveBeenCalledOnce();
    expect(copy.closePage).toHaveBeenCalledOnce();
  });

  it('knows no server for a visitor without a place, and the shared one for a watcher', async () => {
    const nobody = await post('/_demo/here');
    const watcher = await post('/_demo/here', await placeOf('watcher'));
    await post('/_demo/closed', await placeOf('watcher'));

    expect(await nobody.json()).toEqual({ isOpen: false, isWatchOnly: false });
    expect(await watcher.json()).toEqual({ isOpen: true, isWatchOnly: true });
    expect(copies).not.toHaveBeenCalled();
  });

  it('destroys the copy of a visitor who leaves, and takes their cookie back', async () => {
    const answer = await post('/_demo/leave', await placeOf({ copy: 'mine' }));

    expect(copy.end).toHaveBeenCalledOnce();
    expect(await answer.json()).toEqual({ isOpen: false });
    expect(answer.headers.get('set-cookie')).toContain('Max-Age=0');
    expect((await post('/_demo/leave')).status).toBe(200);
  });
});

describe('the server', () => {
  it('is the shared one for an app that has no place, and closed to it in the same way', async () => {
    const server = watchServer();

    const answer = await ask('/api/movies');
    const closed = await ask('/api/admin/store/install', { method: 'POST' });

    expect(await answer.json()).toEqual(SESSION);
    expect(server.mock.calls[0]?.[0].url).toBe('https://watch.example/api/movies');
    expect(closed.status).toBe(403);
    expect(server).toHaveBeenCalledOnce();
  });

  it('is not asked for a page by whoever has no place, who gets the bar', async () => {
    expect(await (await ask('/movies/7')).text()).toBe('/');
    expect(copies).not.toHaveBeenCalled();
  });

  it('is asked for the web app and for its answers', async () => {
    const headers = await placeOf({ copy: 'mine' });

    expect(await (await ask('/admin', { headers })).text()).toBe('from the copy');
    expect(await (await ask('/api/movies', { headers })).text()).toBe('from the copy');
  });

  it('keeps a socket open to the page', async () => {
    const socket = Object.defineProperty(new Response(null), 'status', { value: 101 });
    copy.fetch.mockResolvedValueOnce(socket);

    const answer = await ask('/api/events', { headers: await placeOf({ copy: 'a' }) });

    expect(answer).toBe(socket);
  });

  it('hears nothing of what is closed, nor of a file', async () => {
    const headers = await placeOf({ copy: 'mine' });

    const closed = await ask('/api/admin/store/install', { method: 'POST', headers });
    const file = await ask('/api/me/avatar', {
      method: 'POST',
      headers: { ...headers, 'content-type': 'image/png' },
      body: 'x',
    });

    expect([closed.status, file.status]).toEqual([403, 403]);
    expect(await closed.json()).toEqual({ error: 'This is closed in the demo.' });
    expect(await file.json()).toEqual({ error: 'The demo takes no files.' });
    expect(copy.fetch).not.toHaveBeenCalled();
  });

  it('has no service worker, which would keep the page after the copy is gone', async () => {
    const headers = await placeOf({ copy: 'mine' });

    expect((await ask('/sw.js', { headers })).status).toBe(404);
  });

  it('is the shared one for a watcher, for answers only, without the cookie', async () => {
    const headers = await placeOf('watcher');
    const server = watchServer();

    await ask('/api/movies?page=2', { headers });
    const page = await ask('/admin', { headers });

    const asked = server.mock.calls[0]?.[0];
    expect(asked?.url).toBe('https://watch.example/api/movies?page=2');
    expect(asked?.headers.has('cookie')).toBe(false);
    expect(page.status).toBe(404);
    expect(server).toHaveBeenCalledOnce();
  });
});
