import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveArtifact } from '../../install/artifact';
import { SHIELD } from '../../shared/television.fixture';
import { ANDROID_PACKAGE, androidSources, resolveAndroidArtifact } from './artifact';

const { globbed } = vi.hoisted(() => ({ globbed: new Map<string, string[]>() }));

vi.mock('../../install/artifact', async (original) => ({
  ...(await original<typeof import('../../install/artifact')>()),
  resolveArtifact: vi.fn(),
}));
vi.mock('node:fs', () => ({ statSync: () => ({ mtimeMs: 0 }) }));
vi.mock('../../shared/root', () => ({ root: '/kroma' }));

vi.mock('../../install/matching-paths', () => ({
  matchingPaths: (base: string, pattern: string) =>
    (globbed.get(pattern) ?? []).map((name) => join(base, name)),
}));

beforeEach(() => {
  globbed.clear();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('androidSources', () => {
  it('offers the package built here and the two releases', () => {
    globbed.set('out/*.apk', ['KROMA-androidtv-0.1.33.apk']);

    expect(androidSources()).toEqual(['local', 'stable', 'canary']);
  });

  it('offers the releases alone when nothing has been built here', () => {
    expect(androidSources()).toEqual(['stable', 'canary']);
  });
});

describe('resolveAndroidArtifact', () => {
  it('leaves the Android TV package to the release workflow', async () => {
    const request = { tv: SHIELD, source: 'build', log: () => {} } as const;

    await expect(resolveAndroidArtifact(request)).rejects.toThrow(/release workflow/);
  });

  it('looks for the package under the id the downloads are kept by', async () => {
    await resolveAndroidArtifact({ tv: SHIELD, log: () => {} });

    expect(vi.mocked(resolveArtifact).mock.calls[0]?.[0]).toEqual({
      id: 'androidtv',
      kind: ANDROID_PACKAGE,
    });
  });
});
