import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FetchJson } from '@kromatv/registry';
import type { Plugin } from 'vite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { communityRegistries, fetchDocument } from './community-plugin';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kroma-community-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function listing(registries: unknown[]): string {
  const path = join(dir, 'community.json');
  writeFileSync(path, JSON.stringify({ registries }));
  return path;
}

function hooks(plugin: Plugin) {
  const { resolveId, load } = plugin;
  if (typeof resolveId !== 'function' || typeof load !== 'function') {
    throw new TypeError('the plugin has no resolveId or load');
  }
  const warn = vi.fn();
  return {
    warn,
    resolve: (id: string): unknown => Reflect.apply(resolveId, {}, [id, undefined, {}]),
    load: (id: unknown): unknown => Reflect.apply(load, { warn }, [id]),
  };
}

async function source(path: string, fetchJson: FetchJson = vi.fn()) {
  const plugin = hooks(communityRegistries(path, fetchJson));
  const code = await plugin.load(await plugin.resolve('virtual:kroma-community'));
  return { code, warn: plugin.warn };
}

describe('communityRegistries', () => {
  it('serves the registries that answered as the default export', async () => {
    const { code } = await source(listing([]));

    expect(code).toBe('export default [];');
  });

  it('names a registry it skipped in the build output', async () => {
    const path = listing([
      { id: 'gone', name: 'Gone', author: 'A', repo: 'a/b', url: 'https://gone.test' },
    ]);

    const { warn } = await source(path, vi.fn().mockRejectedValue(new Error('offline')));

    expect(warn).toHaveBeenCalledWith('community registries: skipped gone: Error: offline');
  });

  it('fails the build on a list that does not parse', async () => {
    const path = listing([{ id: 'Not A Slug' }]);

    await expect(source(path)).rejects.toThrow();
  });

  it('leaves every other module to the next plugin', async () => {
    const plugin = hooks(communityRegistries(listing([])));

    expect([plugin.resolve('react'), plugin.load('react')]).toEqual([undefined, undefined]);
  });
});

describe('fetchDocument', () => {
  it('reads a document as JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ apiVersion: 1 })),
    );

    expect(await fetchDocument('https://a.test/registry.json')).toEqual({ apiVersion: 1 });
  });

  it('refuses a document the host did not serve', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 404 })),
    );

    await expect(fetchDocument('https://a.test/registry.json')).rejects.toThrow('HTTP 404');
  });

  it('refuses a document larger than a registry ever needs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('x'.repeat(2_000_001))),
    );

    await expect(fetchDocument('https://a.test/index.json')).rejects.toThrow('larger than');
  });
});
