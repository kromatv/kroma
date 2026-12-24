import { afterEach, describe, expect, it, vi } from 'vitest';
import { publishedVersions, withDescriptions } from './version-history';
import { requestUrl } from './request-url.fixture';

const SRI = `sha256-${btoa(String.fromCharCode(...Array(32).fill(0xab)))}`;

const OLD = {
  schemaVersion: 3,
  engines: { server: '>=0.1.38' },
  artifacts: [{ target: null, url: 'https://dl/old.kmod', size: 9, integrity: SRI }],
};

const HISTORY = { schema: 1, modules: { 'tv.kroma.demo': { '0.9.0': OLD } } };

function serving(body: unknown, status = 200) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      calls.push(requestUrl(input));
      return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
    }),
  );
  return calls;
}

const bg = () => vi.fn();

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('publishedVersions', () => {
  it('reads what each version of a module needs', async () => {
    vi.stubGlobal('caches', undefined);
    serving(HISTORY);

    const published = await publishedVersions({}, bg(), 'tv.kroma.demo');

    expect(published?.versions['0.9.0']?.engines).toEqual({ server: '>=0.1.38' });
  });

  it('reads when each version came out, and does without when the history says nothing', async () => {
    const releasedAt = { 'tv.kroma.demo@0.9.0': '2026-10-15T18:26:07Z' };
    vi.stubGlobal('caches', undefined);
    serving({ ...HISTORY, releasedAt });
    const dated = await publishedVersions({}, bg(), 'tv.kroma.demo');
    serving(HISTORY);
    const undated = await publishedVersions({}, bg(), 'tv.kroma.demo');

    expect(dated?.releasedAt).toEqual(releasedAt);
    expect(undated?.releasedAt).toEqual({});
  });

  it('reads the history off the repository the registry serves', async () => {
    vi.stubGlobal('caches', undefined);
    const calls = serving(HISTORY);

    await publishedVersions({ GITHUB_REPO: 'someone/fork' }, bg(), 'tv.kroma.demo');

    expect(calls).toEqual([
      'https://github.com/someone/fork/releases/download/modules/history.json',
    ]);
  });

  it('answers nothing for a module the history does not name', async () => {
    vi.stubGlobal('caches', undefined);
    serving(HISTORY);

    expect(await publishedVersions({}, bg(), 'tv.kroma.other')).toBeUndefined();
  });

  it('answers nothing when the history cannot be fetched', async () => {
    vi.stubGlobal('caches', undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    serving('down', 503);

    expect(await publishedVersions({}, bg(), 'tv.kroma.demo')).toBeUndefined();
  });

  it('answers nothing when what it fetched is not JSON', async () => {
    vi.stubGlobal('caches', undefined);
    serving('<html>');

    expect(await publishedVersions({}, bg(), 'tv.kroma.demo')).toBeUndefined();
  });

  it('answers nothing for a document in a shape it does not read', async () => {
    vi.stubGlobal('caches', undefined);
    serving({ schema: 2, modules: HISTORY.modules });

    expect(await publishedVersions({}, bg(), 'tv.kroma.demo')).toBeUndefined();
  });
});

describe('withDescriptions', () => {
  const bare = { artifacts: OLD.artifacts };

  it('replaces a bare listed version with its full description', () => {
    const known = withDescriptions({ versions: { '0.9.0': bare } }, { '0.9.0': OLD });

    expect(known?.versions?.['0.9.0']).toEqual(OLD);
  });

  it('keeps a version only the listing knows', () => {
    const known = withDescriptions({ versions: { '0.8.0': bare } }, { '0.9.0': OLD });

    expect(Object.keys(known?.versions ?? {}).sort()).toEqual(['0.8.0', '0.9.0']);
  });

  it('leaves the listing as it is when there is no history', () => {
    const listed = { versions: { '0.8.0': bare } };

    expect(withDescriptions(listed, undefined)).toBe(listed);
  });
});
