import { describe, expect, it } from 'vitest';
import { asset as spk, releaseOf } from './github-releases.fixture';
import type { GhAsset, GhRelease } from './release-entries';
import { releaseEntries } from './release-entries';

const asset = (name: string, updated_at?: string): GhAsset => ({ ...spk(name), updated_at });

const release = (over: Partial<GhRelease> = {}) =>
  releaseOf('1.0.0-1', { body: ' Notes. ', ...over });

describe('releaseEntries', () => {
  it('offers the newest package of each arch, Intel first', () => {
    const assets = [
      asset('kroma-1.0.0-1-aarch64.spk', '2026-07-01'),
      asset('kroma-1.0.0-1-x86_64.spk', '2026-07-01'),
      asset('kroma-1.0.0-2-x86_64.spk', '2026-07-02'),
      asset('kroma-1.0.0-0-x86_64.spk'),
      asset('kroma-1.0.0-3-x86_64.spk.json', '2026-07-03'),
    ];

    expect(releaseEntries(release({ assets })).map(({ arch, spkName }) => [arch, spkName])).toEqual(
      [
        ['x86_64', 'kroma-1.0.0-2-x86_64.spk'],
        ['aarch64', 'kroma-1.0.0-1-aarch64.spk'],
      ],
    );
  });

  it('offers nothing for a draft, nor for a prerelease that is not the canary', () => {
    expect(releaseEntries(release({ draft: true }))).toEqual([]);
    expect(releaseEntries(release({ draft: true, tag_name: 'canary' }))).toEqual([]);
    expect(releaseEntries(release({ prerelease: true }))).toEqual([]);
  });

  it('dates the canary by its upload, and a stable release by its publication', () => {
    const assets = [asset('kroma-1.0.0-1-x86_64.spk', '2026-08-09')];

    expect(releaseEntries(release({ tag_name: 'canary', prerelease: true, assets }))).toMatchObject(
      [{ channel: 'canary', publishedAt: '2026-08-09' }],
    );
    expect(releaseEntries(release({ assets }))).toMatchObject([
      { channel: 'stable', publishedAt: '2026-07-01T00:00:00Z' },
    ]);
  });

  it('falls back on the tag for a release with no name, and trims its notes', () => {
    expect(releaseEntries(release({ name: '' }))).toMatchObject([
      { releaseName: 'v1.0.0', notes: 'Notes.' },
    ]);
  });
});
