import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { communityDocument } from './community-document';
import { background, stubEdgeCache } from './edge-cache.fixture';

const DOCUMENT = 'https://acme.test/registry.json';
const FRESH = `https://kroma-modules.cache/community-fresh?url=${encodeURIComponent(DOCUMENT)}`;
const STALE = `https://kroma-modules.cache/community-stale?url=${encodeURIComponent(DOCUMENT)}`;
const Named = z.object({ name: z.string() });

function host(answer: () => Response) {
  const requests: Request[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init?: RequestInit) => {
      requests.push(new Request(input, init));
      return answer();
    }),
  );
  return requests;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('communityDocument', () => {
  it('reads a document through its schema, naming itself and bounding the wait', async () => {
    vi.stubGlobal('caches', undefined);
    const requests = host(() => Response.json({ name: 'Acme', extra: 1 }));

    const document = await communityDocument(DOCUMENT, Named, () => {});

    expect(document).toEqual({ name: 'Acme' });
    expect(requests[0]?.headers.get('user-agent')).toBe('kroma-modules-site');
    expect(requests[0]?.signal).toBeInstanceOf(AbortSignal);
  });

  it('keeps a document that parsed fresh for an hour and stale for a week', async () => {
    const store = stubEdgeCache();
    host(() => Response.json({ name: 'Acme' }));
    const { waitUntil, settled } = background();

    await communityDocument(DOCUMENT, Named, waitUntil);
    await settled();

    expect([FRESH, STALE].map((key) => store.get(key)?.headers.get('cache-control'))).toEqual([
      'public, max-age=3600',
      'public, max-age=604800',
    ]);
  });

  it('answers the fresh copy without asking the author again', async () => {
    stubEdgeCache().set(FRESH, Response.json({ name: 'Cached' }));
    const requests = host(() => Response.json({ name: 'Live' }));

    const document = await communityDocument(DOCUMENT, Named, () => {});

    expect(document).toEqual({ name: 'Cached' });
    expect(requests).toEqual([]);
  });

  it('answers the week-old copy when the author host fails', async () => {
    stubEdgeCache().set(STALE, Response.json({ name: 'Last week' }));
    host(() => new Response('', { status: 502 }));

    expect(await communityDocument(DOCUMENT, Named, () => {})).toEqual({ name: 'Last week' });
  });

  it('keeps nothing of a document that does not parse', async () => {
    const store = stubEdgeCache();
    host(() => Response.json({ title: 'not a name' }));

    const read = communityDocument(DOCUMENT, Named, () => {});

    await expect(read).rejects.toThrow();
    expect(store.size).toBe(0);
  });

  it('refuses a document the host did not serve', async () => {
    vi.stubGlobal('caches', undefined);
    host(() => new Response('', { status: 404 }));

    await expect(communityDocument(DOCUMENT, Named, () => {})).rejects.toThrow('HTTP 404');
  });

  it('refuses a document that announces more than a registry ever needs', async () => {
    vi.stubGlobal('caches', undefined);
    host(() => new Response('{}', { headers: { 'content-length': '2000001' } }));

    await expect(communityDocument(DOCUMENT, Named, () => {})).rejects.toThrow('larger than');
  });

  it('refuses a body longer than a registry ever needs', async () => {
    vi.stubGlobal('caches', undefined);
    host(() => new Response('x'.repeat(2_000_001)));

    await expect(communityDocument(DOCUMENT, Named, () => {})).rejects.toThrow('larger than');
  });
});
