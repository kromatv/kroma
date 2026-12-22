import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from './worker.ts';

vi.mock('@tanstack/react-start/server-entry', () => ({
  default: { fetch: () => Promise.resolve(new Response('a page', { status: 200 })) },
}));
vi.mock('./src/paraglide/server.js', () => ({
  paraglideMiddleware: (_request: Request, resolve: () => Promise<Response>) => resolve(),
}));

const ctx = { waitUntil: () => undefined };
const env = {
  GITHUB_TOKEN: 'token',
  ASSETS: { fetch: () => Promise.resolve(new Response('a film')) },
};
const get = (path: string, method = 'GET') =>
  worker.fetch(new Request(`https://kroma.tv${path}`, { method }), env, ctx);

const CANARY_RUN = {
  path: '.github/workflows/release.yml',
  head_branch: 'main',
  event: 'push',
  conclusion: 'success',
  head_repository: { full_name: 'kromatv/kroma' },
};

const TIZEN_ARTIFACT = { id: 9, name: 'kroma-tizen-tpk', size_in_bytes: 1024, expired: false };

const ok = (body: unknown) =>
  Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });

function github(over: { run?: object; artifacts?: object[]; location?: string } = {}) {
  const upstream = vi.fn().mockImplementation((input: unknown) => {
    const url = String(input);
    if (url.endsWith('/zip')) {
      return Promise.resolve({
        headers: new Headers(over.location ? { location: over.location } : {}),
      });
    }
    if (url.includes('/artifacts')) {
      return ok({ artifacts: over.artifacts ?? [TIZEN_ARTIFACT] });
    }
    return ok(over.run ?? CANARY_RUN);
  });
  vi.stubGlobal('fetch', upstream);
  return upstream;
}

afterEach(() => vi.unstubAllGlobals());

describe('the site worker', () => {
  it('hands anything that is not the API to the page handler', async () => {
    const res = await get('/download/archive');

    expect(res.status).toBe(200);
    expect(await res.text()).toBe('a page');
  });

  it('sends a film in the parts the browser asks for', async () => {
    const request = new Request('https://kroma.tv/reel/films-960.mp4', {
      headers: { range: 'bytes=2-' },
    });

    const res = await worker.fetch(request, env, ctx);

    expect(res.status).toBe(206);
    expect(await res.text()).toBe('film');
  });

  it('refuses a method the API does not answer', async () => {
    expect((await get('/api/canary/index.json', 'POST')).status).toBe(405);
  });

  it('answers 404 for a path under the API that is not a route', async () => {
    expect((await get('/api/canary/nope')).status).toBe(404);
  });

  it('refuses a run id a path segment could otherwise smuggle in', async () => {
    expect((await get('/api/canary/dl/0/tizen')).status).toBe(404);
  });

  it('refuses a platform this channel does not offer', async () => {
    expect((await get('/api/canary/dl/12345/plan9')).status).toBe(404);
  });

  it('answers 503 rather than throwing when GitHub cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    const res = await get('/api/canary/index.json');

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'canary unavailable' });
  });

  it('lists the builds a run left, pointing every file at this origin', async () => {
    const run = {
      id: 32406018041,
      head_sha: 'a'.repeat(40),
      html_url: 'https://github.com/x/y/actions/runs/32406018041',
      updated_at: '2026-08-20T19:14:35Z',
      display_title: 'a commit',
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: unknown) => {
        const url = String(input);
        if (url.includes('/runs?')) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () => Promise.resolve({ workflow_runs: [run] }),
          });
        }
        if (url.includes('/artifacts')) {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () =>
              Promise.resolve({
                artifacts: [
                  { id: 9, name: 'kroma-tizen-tpk', size_in_bytes: 1024, expired: false },
                ],
              }),
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          text: () => Promise.resolve('version = "0.1.39"'),
        });
      }),
    );

    const res = await get('/api/canary/index.json?limit=1');
    const body = (await res.json()) as { builds: { files: { url: string }[] }[] };

    expect(res.status).toBe(200);
    expect(body.builds[0]?.files[0]?.url).toBe('https://kroma.tv/api/canary/dl/32406018041/tizen');
  });

  it('redirects a download to the storage URL, so the bytes never cross this worker', async () => {
    github({ location: 'https://blob/x.zip' });

    const res = await get('/api/canary/dl/32406018041/tizen');

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('https://blob/x.zip');
  });

  it('refuses a run the release workflow did not build from main', async () => {
    const upstream = github({
      location: 'https://blob/x.zip',
      run: {
        path: '.github/workflows/ci.yml',
        head_branch: 'feature',
        event: 'pull_request',
        conclusion: 'success',
        head_repository: { full_name: 'someone/kroma' },
      },
    });

    const res = await get('/api/canary/dl/777/tizen');

    expect(res.status).toBe(404);
    expect(upstream.mock.calls.map(([url]) => String(url))).toEqual([
      'https://api.github.com/repos/kromatv/kroma/actions/runs/777',
    ]);
  });

  it('answers 502 when GitHub declines to hand over a signed URL', async () => {
    github();

    expect((await get('/api/canary/dl/32406018041/tizen')).status).toBe(502);
  });

  it('answers 404 for a build whose artifacts this platform has none of', async () => {
    github({ artifacts: [] });

    expect((await get('/api/canary/dl/32406018041/tizen')).status).toBe(404);
  });
});

const release = (tag: string) => ({
  tag_name: tag,
  prerelease: true,
  html_url: `https://github.com/kromatv/kroma/releases/tag/${tag}`,
  assets: [
    {
      name: 'KROMA_0.1.40-3580000_aarch64.dmg',
      size: 1024,
      browser_download_url: `https://github.com/kromatv/kroma/releases/download/${tag}/KROMA_0.1.40-3580000_aarch64.dmg`,
      created_at: '2026-10-20T12:30:00Z',
    },
  ],
});

describe('live installer downloads', () => {
  it('finds the Apple silicon installer without rebuilding the site and caches the response', async () => {
    const put = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('caches', { default: { match: vi.fn().mockResolvedValue(undefined), put } });
    const upstream = vi
      .fn()
      .mockImplementation((url: string) =>
        Promise.resolve(
          url.endsWith('/desktop-latest')
            ? Response.json(release('desktop-latest'))
            : new Response(null, { status: 404 }),
        ),
      );
    vi.stubGlobal('fetch', upstream);
    const response = await get('/api/downloads/canary.json');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=300');
    expect(JSON.stringify(await response.json())).toContain('_aarch64.dmg');
    expect(upstream).toHaveBeenCalledTimes(2);
    expect(put).toHaveBeenCalledTimes(1);
  });

  it('serves a cached listing without calling GitHub again', async () => {
    vi.stubGlobal('caches', {
      default: { match: vi.fn().mockResolvedValue(Response.json([release('desktop-latest')])) },
    });
    const upstream = vi.fn();
    vi.stubGlobal('fetch', upstream);
    expect((await get('/api/downloads/canary.json')).status).toBe(200);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('does not cache an upstream failure', async () => {
    const put = vi.fn();
    vi.stubGlobal('caches', { default: { match: vi.fn().mockResolvedValue(undefined), put } });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const response = await get('/api/downloads/canary.json');
    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(put).not.toHaveBeenCalled();
  });

  it('refuses writes to the public listing', async () => {
    expect((await get('/api/downloads/canary.json', 'POST')).status).toBe(405);
  });
});
