import { describe, expect, it, vi } from 'vitest';
import { PRERENDER_HEADER } from './src/lib/prerender.ts';
import worker from './worker.ts';

vi.mock('@tanstack/react-start/server-entry', () => ({
  default: { fetch: () => Promise.resolve(new Response('a page', { status: 200 })) },
}));
vi.mock('#site/lib/baked-releases', () => ({
  stable: {
    downloads: [{ target: 'androidtv', url: 'https://files.example/KROMA-androidtv-0.1.41.apk' }],
  },
  canary: [],
}));
vi.mock('./src/paraglide/server.js', () => ({
  paraglideMiddleware: (_request: Request, resolve: () => Promise<Response>) => resolve(),
}));

const ctx = { waitUntil: () => undefined };
const BUILT: Record<string, string> = { '/404': 'nothing here', '/reel/films-960.mp4': 'a film' };
const env = {
  GITHUB_TOKEN: 'token',
  ASSETS: {
    fetch: ({ url }: Request) => {
      const file = BUILT[new URL(url).pathname];
      return Promise.resolve(new Response(file, { status: file ? 200 : 404 }));
    },
  },
  KEPT_FILES: {
    getWithMetadata: (key: string) =>
      Promise.resolve({
        value: key === 'assets/old-1.js' ? new Response('an old part').body : null,
        metadata: { type: 'text/javascript' },
      }),
  },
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

const RUN = {
  id: 32406018041,
  head_sha: 'a'.repeat(40),
  html_url: 'https://github.com/x/y/actions/runs/32406018041',
  updated_at: '2026-08-20T19:14:35Z',
  display_title: 'a commit',
};

interface Answers {
  run?: object;
  artifacts?: object[] | null;
  location?: string;
}

function github({ run = CANARY_RUN, artifacts = [TIZEN_ARTIFACT], location }: Answers = {}) {
  const upstream = vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.endsWith('/zip')) {
      return new Response(null, { headers: location ? { location } : {} });
    }
    if (url.endsWith('/Cargo.toml')) {
      return new Response('version = "0.1.39"');
    }
    if (url.includes('/artifacts')) {
      return artifacts ? Response.json({ artifacts }) : new Response(null, { status: 404 });
    }
    return Response.json(url.includes('/runs?') ? { workflow_runs: [RUN] } : run);
  });
  vi.stubGlobal('fetch', upstream);
  return upstream;
}

describe('the site worker', () => {
  it('draws the page the build asks for', async () => {
    const request = new Request('https://kroma.tv/download/archive', {
      headers: { [PRERENDER_HEADER]: '1' },
    });

    const res = await worker.fetch(request, env, ctx);

    expect(res.status).toBe(200);
    expect(await res.text()).toBe('a page');
  });

  it('draws the page itself while the site is not built', async () => {
    const bare = { ...env, ASSETS: { fetch: async () => new Response(null, { status: 404 }) } };

    const res = await worker.fetch(new Request('https://kroma.tv/download'), bare, ctx);

    expect(await res.text()).toBe('a page');
  });

  it('answers an address that leads nowhere with the page that says so', async () => {
    const res = await get('/nothing/here');

    expect(res.status).toBe(404);
    expect(await res.text()).toBe('nothing here');
  });

  it('sends a television from the short address to its file', async () => {
    const res = await get('/tv.apk');

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('https://files.example/KROMA-androidtv-0.1.41.apk');
  });

  it('serves the file of another version of the site', async () => {
    const res = await get('/assets/old-1.js');

    expect(res.status).toBe(200);
    expect(await res.text()).toBe('an old part');
  });

  it('sends a film in the parts the browser asks for', async () => {
    const request = new Request('https://kroma.tv/reel/films-960.mp4', {
      headers: { range: 'bytes=2-' },
    });

    const res = await worker.fetch(request, env, ctx);

    expect(res.status).toBe(206);
    expect(await res.text()).toBe('film');
  });

  it.each(['/api/canary/index.json', '/api/downloads/canary.json'])(
    'refuses to write to %s',
    async (path) => {
      expect((await get(path, 'POST')).status).toBe(405);
    },
  );

  it.each([
    ['a path that is not a route', '/nope'],
    ['a run id a path segment could otherwise smuggle in', '/dl/0/tizen'],
    ['a platform this channel does not offer', '/dl/12345/beos'],
  ])('answers 404 for %s', async (_, path) => {
    expect((await get(`/api/canary${path}`)).status).toBe(404);
  });

  it('answers 503 rather than throwing when GitHub cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    const res = await get('/api/canary/index.json');

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'canary unavailable' });
  });

  it('lists the builds a run left, pointing every file at this origin', async () => {
    github();

    const res = await get('/api/canary/?limit=1');

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      builds: [
        {
          version: '0.1.39',
          files: [{ url: 'https://kroma.tv/api/canary/dl/32406018041/tizen' }],
        },
      ],
    });
  });

  it.each(['/dl/32406018041/tizen', '/dl/tizen'])(
    'redirects %s to the storage URL, so the bytes never cross this worker',
    async (path) => {
      github({ location: 'https://blob/x.zip' });

      const res = await get(`/api/canary${path}`);

      expect(res.status).toBe(302);
      expect(res.headers.get('location')).toBe('https://blob/x.zip');
    },
  );

  it('refuses a run the release workflow did not build from main', async () => {
    const upstream = github({
      location: 'https://blob/x.zip',
      run: { ...CANARY_RUN, path: '.github/workflows/ci.yml' },
    });

    const res = await get('/api/canary/dl/777/tizen');

    expect(res.status).toBe(404);
    expect(upstream.mock.calls).toEqual([
      ['https://api.github.com/repos/kromatv/kroma/actions/runs/777', expect.anything()],
    ]);
  });

  it('answers 502 when GitHub declines to hand over a signed URL', async () => {
    github();

    expect((await get('/api/canary/dl/32406018041/tizen')).status).toBe(502);
  });

  it.each([{ artifacts: [] }, { artifacts: null }])(
    'neither lists nor hands over a build whose files are gone: %o',
    async (answers) => {
      github(answers);

      const index = await get('/api/canary/index.json');
      const download = await get('/api/canary/dl/32406018041/tizen');

      expect(await index.json()).toMatchObject({ builds: [] });
      expect(download.status).toBe(404);
    },
  );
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
    expect(upstream).toHaveBeenCalledTimes(5);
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
});
