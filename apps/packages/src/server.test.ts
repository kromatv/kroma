import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import server from './server';
import { ghServing, releaseOf } from './lib/github-releases.fixture';

const rendered = vi.hoisted(() => [] as string[]);

vi.mock('@tanstack/react-start/server-entry', () => ({
  default: {
    fetch: (request: Request) => {
      rendered.push(new URL(request.url).pathname);
      return new Response('<html lang="fr"><head></head><body>browse</body></html>', {
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    },
  },
}));

const ctx = () => ({ waitUntil: vi.fn() });

const req = (path: string, init?: RequestInit) =>
  new Request(`https://packages.kroma.tv${path}`, init);

beforeEach(() => {
  rendered.length = 0;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the worker entry', () => {
  it('answers a machine route itself, without rendering a page', async () => {
    const calls = ghServing([releaseOf('1.2.3-3439372')]);
    const res = await server.fetch(req('/ping'), {}, ctx());
    expect(await res.text()).toBe('pong');
    expect(calls).toEqual([]);
    expect(rendered).toEqual([]);
  });

  it('threads its env through to the catalog the feed is built from', async () => {
    const calls = ghServing([releaseOf('1.2.3-3439372')]);
    const res = await server.fetch(req('/catalog.json'), { GITHUB_REPO: 'someone/fork' }, ctx());
    const body = (await res.json()) as { packages: { version: string }[] };
    expect(body.packages[0]?.version).toBe('1.2.3-3439372');
    expect(calls[0]).toBe('https://api.github.com/repos/someone/fork/releases/latest');
  });

  it('sends a browser at the root on to the browsable list', async () => {
    ghServing([releaseOf('1.2.3-3439372')]);
    const res = await server.fetch(req('/', { headers: { accept: 'text/html' } }), {}, ctx());
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('https://packages.kroma.tv/browse');
  });

  it('renders a page route with the ground stamped and the kit stylesheet inlined', async () => {
    ghServing([releaseOf('1.2.3-3439372')]);
    const res = await server.fetch(
      req('/browse', { headers: { cookie: 'kroma-theme=light' } }),
      {},
      ctx(),
    );
    const html = await res.text();

    expect(rendered).toEqual(['/browse']);
    expect(html).toContain('<html data-theme="light" lang="fr">');
    expect(html).toContain('<style id="react-native-stylesheet">');
  });
});
