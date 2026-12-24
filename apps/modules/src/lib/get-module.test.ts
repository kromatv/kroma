import { afterEach, describe, expect, it, vi } from 'vitest';
import { moduleIdInput, moduleVersions } from './get-module';
import { requestUrl } from './request-url.fixture';

const HISTORY = {
  schema: 1,
  modules: {
    'tv.kroma.vpn': {
      '1.0.0': {
        artifacts: [
          {
            target: null,
            url: 'https://dl.test/vpn.kmod',
            size: 42,
            integrity: `sha256-${btoa('\xab'.repeat(32))}`,
          },
        ],
      },
    },
  },
  releasedAt: { 'tv.kroma.vpn@1.0.0': '2026-02-01T00:00:00Z' },
};

function upstream() {
  const calls: string[] = [];
  vi.stubGlobal('caches', undefined);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      calls.push(requestUrl(input));
      return Response.json(HISTORY);
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('moduleVersions', () => {
  it('reads back every version the module has released', async () => {
    upstream();
    expect(await moduleVersions({ data: { id: 'tv.kroma.vpn' } })).toEqual([
      {
        version: '1.0.0',
        tag: 'tv.kroma.vpn@1.0.0',
        publishedAt: '2026-02-01T00:00:00Z',
        url: 'https://dl.test/vpn.kmod',
        size: 42,
      },
    ]);
  });

  it('refuses an id that is not a module id, without ever reaching GitHub', async () => {
    const calls = upstream();
    for (const id of ['../../etc/passwd', 'a', '', 'tv kroma vpn', 'a'.repeat(65)]) {
      expect(await moduleVersions({ data: { id } })).toEqual([]);
    }
    expect(calls).toEqual([]);
  });
});

describe('moduleIdInput', () => {
  it('carries the id across and drops whatever else the caller attached', () => {
    const payload = { id: 'tv.kroma.vpn', repo: 'someone/fork' } as { id: string };
    expect(moduleIdInput(payload)).toEqual({ id: 'tv.kroma.vpn' });
  });
});
