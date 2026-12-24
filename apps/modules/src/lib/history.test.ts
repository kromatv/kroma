import { afterEach, describe, expect, it, vi } from 'vitest';
import { moduleHistory } from './history';

const INTEGRITY = `sha256-${btoa('\xab'.repeat(32))}`;

const bundle = (url: string, target: string | null = null) => ({
  target,
  url,
  size: 20,
  integrity: INTEGRITY,
});

function serving(history: unknown, status = 200) {
  vi.stubGlobal('caches', undefined);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(history, { status })),
  );
}

const history = (id: string) => moduleHistory({}, () => {}, id);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('moduleHistory', () => {
  it('lists every version of one module in the order of the history, each with its date', async () => {
    serving({
      schema: 1,
      modules: {
        'tv.kroma.vpn': {
          '0.10.0': { artifacts: [bundle('https://dl.test/new.kmod')] },
          '0.9.0': { artifacts: [bundle('https://dl.test/old.kmod')] },
        },
        'tv.kroma.mdns': { '0.1.0': { artifacts: [bundle('https://dl.test/mdns.kmod')] } },
      },
      releasedAt: { 'tv.kroma.vpn@0.10.0': '2026-03-01T00:00:00Z' },
    });

    const rows = await history('tv.kroma.vpn');

    expect(rows).toEqual([
      {
        version: '0.10.0',
        tag: 'tv.kroma.vpn@0.10.0',
        publishedAt: '2026-03-01T00:00:00Z',
        url: 'https://dl.test/new.kmod',
        size: 20,
      },
      {
        version: '0.9.0',
        tag: 'tv.kroma.vpn@0.9.0',
        publishedAt: undefined,
        url: 'https://dl.test/old.kmod',
        size: 20,
      },
    ]);
  });

  it('offers no download for a version built once per platform', async () => {
    const artifacts = [
      bundle('https://dl.test/mac.kmod', 'aarch64-apple-darwin'),
      bundle('https://dl.test/linux.kmod', 'x86_64-unknown-linux-musl'),
    ];
    serving({ schema: 1, modules: { 'tv.kroma.vpn': { '0.1.0': { artifacts } } } });

    const [row] = await history('tv.kroma.vpn');

    expect(row).toMatchObject({ version: '0.1.0', url: undefined, size: undefined });
  });

  it('answers an unknown module id with no history at all', async () => {
    serving({ schema: 1, modules: {} });

    expect(await history('tv.kroma.absent')).toEqual([]);
  });

  it('answers empty when the history cannot be fetched', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    serving('down', 503);

    expect(await history('tv.kroma.vpn')).toEqual([]);
  });
});
