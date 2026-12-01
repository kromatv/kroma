import { afterEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, loadCatalog, throughEdge, UNAVAILABLE } from './source';
import { requestUrl } from './request-url.fixture';

const FRESH = 'https://kroma-modules.cache/catalog-fresh';
const STALE = 'https://kroma-modules.cache/catalog-stale';

const BODY = JSON.stringify({ schema: 2, modules: [{ id: 'tv.kroma.vpn' }] });

function edgeCache() {
  const store = new Map<string, Response>();
  vi.stubGlobal('caches', {
    default: {
      match: async (key: string) => store.get(key)?.clone(),
      put: async (key: string, res: Response) => {
        store.set(key, res);
      },
    },
  });
  return store;
}

function background() {
  const pending: Promise<unknown>[] = [];
  return {
    waitUntil: (p: Promise<unknown>) => {
      pending.push(p);
    },
    settled: () => Promise.all(pending),
  };
}

function upstream(body: string, status = 200) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      calls.push(requestUrl(input));
      return new Response(body, { status });
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('jsonResponse', () => {
  it('is cacheable by anyone, for as long as it was told', () => {
    const res = jsonResponse(BODY, 300);
    expect(res.headers.get('content-type')).toBe('application/json');
    expect(res.headers.get('cache-control')).toBe('public, max-age=300');
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
  });
});

describe('loadCatalog', () => {
  it('answers from the fresh edge copy without reaching GitHub', async () => {
    edgeCache().set(FRESH, jsonResponse(BODY, 300));
    const calls = upstream('never asked for');

    expect(await loadCatalog({}, () => {})).toBe(BODY);
    expect(calls).toEqual([]);
  });

  it('fills both edge copies in the background on a miss', async () => {
    const store = edgeCache();
    upstream(BODY);
    const { waitUntil, settled } = background();

    expect(await loadCatalog({}, waitUntil)).toBe(BODY);
    await settled();

    expect(store.get(FRESH)?.headers.get('cache-control')).toBe('public, max-age=300');
    expect(store.get(STALE)?.headers.get('cache-control')).toBe('public, max-age=604800');
    expect(await store.get(STALE)?.clone().text()).toBe(BODY);
  });

  it('serves the week-old copy when GitHub is down', async () => {
    edgeCache().set(STALE, jsonResponse(BODY, 604800));
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      }),
    );

    expect(await loadCatalog({}, () => {})).toBe(BODY);
  });

  it('gives up and logs when neither upstream nor the stale copy can answer', async () => {
    edgeCache();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    upstream('not found', 404);

    expect(await loadCatalog({}, () => {})).toBeNull();
    expect(logged).toHaveBeenCalled();
  });

  it('still works with no edge cache at all, as under vite dev', async () => {
    vi.stubGlobal('caches', undefined);
    const calls = upstream(BODY);

    expect(await loadCatalog({ GITHUB_REPO: 'someone/fork' }, () => {})).toBe(BODY);
    expect(calls).toEqual([
      'https://github.com/someone/fork/releases/download/modules/modules.json',
    ]);
  });
});

describe('throughEdge', () => {
  const COPIES = { fresh: 'https://c.test/fresh', stale: 'https://c.test/stale', maxAge: 3600 };

  it('keeps the fresh copy for the time it was given and the stale one for a week', async () => {
    const store = edgeCache();
    const { waitUntil, settled } = background();

    await throughEdge(COPIES, async () => BODY, waitUntil);
    await settled();

    expect(
      [COPIES.fresh, COPIES.stale].map((key) => store.get(key)?.headers.get('cache-control')),
    ).toEqual(['public, max-age=3600', 'public, max-age=604800']);
  });

  it('answers the stale copy when upstream fails', async () => {
    edgeCache().set(COPIES.stale, jsonResponse(BODY, 604800));

    const body = await throughEdge(
      COPIES,
      () => Promise.reject(new Error('down')),
      () => {},
    );

    expect(body).toBe(BODY);
  });

  it('throws what upstream threw when there is no copy to fall back on', async () => {
    edgeCache();

    const read = throughEdge(
      COPIES,
      () => Promise.reject(new Error('down')),
      () => {},
    );

    await expect(read).rejects.toThrow('down');
  });
});

describe('UNAVAILABLE', () => {
  it('is a catalog shape a KROMA server can still parse', () => {
    expect(JSON.parse(UNAVAILABLE)).toEqual({
      schema: 2,
      modules: [],
      error: 'catalog unavailable',
    });
  });
});
