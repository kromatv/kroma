import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import type { Domains } from '../core/client';
import { bindDomains, domainKey, lazily } from '../core/client';
import { createHeldLists } from '../core/http/held-lists';
import { createRequestContext } from '../core/http/request-context';
import { createRoute } from '../core/http/route';
import { createKromaClient } from '../kroma-client';
import { domains } from './discover';

interface GlobHost {
  glob(pattern: string): Record<string, () => Promise<unknown>>;
}

const folders = Object.keys((import.meta as unknown as GlobHost).glob('./*/*.ts'))
  .filter((path) => path.endsWith('/client.ts'))
  .map(domainKey)
  .sort();

const ctx = createRequestContext({
  route: createRoute('http://kroma.test'),
  fetchFn: vi.fn(),
  token: () => undefined,
  locale: () => undefined,
  refresh: async () => undefined,
  mediaTicket: () => undefined,
  setMediaTicket: vi.fn(),
  held: createHeldLists(),
});

describe('domain discovery', () => {
  it('finds a client for every domain folder, and no domain the folders do not have', () => {
    expect(Object.keys(domains).sort()).toEqual(folders);
  });

  it('names each domain after its folder, so a key cannot drift from a path', () => {
    expect(domainKey('./media/client.ts')).toBe('media');
    expect(domainKey('client.ts')).toBe('');
    for (const name of folders) {
      expect(domains[name]).toBeTypeOf('function');
    }
  });

  it('gives the client one namespace per discovered domain', () => {
    const client = createKromaClient({ baseUrl: 'http://kroma.test' });

    for (const name of Object.keys(domains)) {
      expect(client[name as keyof Domains]).toBeTypeOf('object');
    }
  });

  it('builds a namespace once, when it is first used', () => {
    const media = vi.fn(() => ({ item: 'read' }));
    const admin = vi.fn(() => ({}));
    const client = bindDomains(ctx, { media, admin });

    const read = [client.media, client.media];

    expect(read[0]).toBe(read[1]);
    expect([media, admin].map((built) => built.mock.calls.length)).toEqual([1, 0]);
  });

  it('names every entry of a lazy object without reading one', () => {
    const read = vi.fn(() => 'value');

    const names = Object.keys(lazily({ a: read, b: read }));

    expect(names).toEqual(['a', 'b']);
    expect(read).not.toHaveBeenCalled();
  });

  it('serves the namespaces the types promise', () => {
    const client = createKromaClient({ baseUrl: 'http://kroma.test' });

    expectTypeOf<keyof Domains>().toExtend<string>();
    expect(typeof client.media.item).toBe('function');
    expect(typeof client.admin.backup.export).toBe('function');
    expect(typeof client.accounts.passkeys.list).toBe('function');
  });
});
