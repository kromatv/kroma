import { describe, expect, it } from 'vitest';
import { toCanaryBuilds, toChannelBuilds, versionOf } from './channels.ts';
import { Release } from './release-feed.ts';

const asset = (name: string, createdAt: string | null) => ({
  name,
  size: 1024,
  browser_download_url: `https://github.com/kromatv/kroma/releases/download/canary/${name}`,
  digest: null,
  created_at: createdAt,
});

const PUBLISHED = '2026-07-10T19:42:27Z';

const rolling = (
  tag: string,
  assets: ReturnType<typeof asset>[],
  published: string | null = PUBLISHED,
) =>
  Release.parse({
    tag_name: tag,
    prerelease: true,
    published_at: published,
    html_url: `https://github.com/kromatv/kroma/releases/tag/${tag}`,
    assets,
  });

const CANARY_RUN = [
  asset('tv.kroma.webos_0.1.39_all.ipk', '2026-08-21T03:58:37Z'),
  asset('KROMA-webos-0.1.39-canary.20260821.ipk', '2026-08-21T03:58:37Z'),
  asset('KROMA_0.1.39-canary.20260821_amd64.AppImage', '2026-08-21T03:58:37Z'),
  asset('KROMA-tizen-0.1.39-canary.20260821.tpk', '2026-08-21T03:58:36Z'),
  asset('KROMA-tizen-0.1.39-canary.20260821.wgt', '2026-08-21T03:58:36Z'),
  asset('canary-manifest.json', '2026-08-21T03:58:35Z'),
  asset('KROMA_0.1.39-canary.20260821_x64-setup.exe', '2026-08-21T03:58:35Z'),
  asset('KROMA_0.1.39-canary.20260821_amd64.deb', '2026-08-21T03:58:35Z'),
  asset('KROMA_0.1.39-canary.20260821_aarch64.dmg', '2026-08-21T03:58:35Z'),
  asset('KROMA-androidtv-0.1.39-canary.20260821.apk', '2026-08-21T03:58:35Z'),
];

describe('versionOf', () => {
  it.each([
    ['KROMA_0.1.39-canary.20260821_amd64.AppImage', '0.1.39-canary.20260821'],
    ['KROMA-tizen-0.1.39-canary.20260821.wgt', '0.1.39-canary.20260821'],
    ['kroma-0.1.38.3482831-x86_64.spk', '0.1.38.3482831'],
    ['KROMA_0.1.39-3490257_aarch64.dmg', '0.1.39-3490257'],
    ['tv.kroma.webos_0.1.39_all.ipk', '0.1.39'],
    ['kroma-0.1.39-canary..spk', '0.1.39-canary'],
    ['kroma-canary-x86_64.spk', null],
    ['canary-manifest.json', null],
  ])('reads out of %s the version %s', (name, version) => {
    expect(versionOf(name)).toBe(version);
  });
});

describe('toChannelBuilds', () => {
  it('collects the files one run uploaded into a single build', () => {
    const [canary, ...rest] = toChannelBuilds(rolling('canary', CANARY_RUN));

    expect(rest).toEqual([]);
    expect(canary?.version).toBe('0.1.39-canary.20260821');
    expect(canary?.builtAt).toBe('2026-08-21T03:58:37.000Z');
    expect(canary?.downloads.map((d) => d.target)).toEqual([
      'androidtv',
      'linux-appimage',
      'linux-deb',
      'macos',
      'tizen',
      'tizen-web',
      'webos',
      'windows-exe',
    ]);
  });

  it('offers the native LG app and leaves the web .ipk beside it unclaimed', () => {
    const [canary] = toChannelBuilds(rolling('canary', CANARY_RUN));

    expect(canary?.downloads.map((d) => d.name)).toContain(
      'KROMA-webos-0.1.39-canary.20260821.ipk',
    );
    expect(canary?.downloads.map((d) => d.name)).not.toContain('tv.kroma.webos_0.1.39_all.ipk');
  });

  it('keeps two pushes inside the same hour apart', () => {
    const builds = toChannelBuilds(
      rolling('canary', [
        asset('kroma-0.1.38.3488516-x86_64.spk', '2026-08-19T14:02:37Z'),
        asset('kroma-0.1.38.3488548-x86_64.spk', '2026-08-19T14:40:15Z'),
      ]),
    );

    expect(builds.map((b) => b.version)).toEqual(['0.1.38.3488548', '0.1.38.3488516']);
  });

  it('folds the file naming only the bare version into the dated build beside it', () => {
    const bare = asset('KROMA-webos-0.1.39.ipk', '2026-08-21T03:58:37Z');
    const run = [...CANARY_RUN.filter((a) => !a.name.startsWith('KROMA-webos-')), bare];

    const [canary] = toChannelBuilds(rolling('canary', run));

    expect(canary?.version).toBe('0.1.39-canary.20260821');
    expect(canary?.downloads.map((d) => d.name)).toContain('KROMA-webos-0.1.39.ipk');
  });

  it('holds a run whose uploads are spread over twenty minutes together', () => {
    const builds = toChannelBuilds(
      rolling('desktop-latest', [
        asset('KROMA_0.1.39-3490257_aarch64.dmg', '2026-08-20T19:01:13Z'),
        asset('KROMA_0.1.39-3490257_x64-setup.exe', '2026-08-20T19:15:48Z'),
        asset('KROMA_0.1.39-3490257_amd64.deb', '2026-08-20T19:23:32Z'),
        asset('KROMA_0.1.39-3490257_amd64.AppImage', '2026-08-20T19:24:19Z'),
      ]),
    );

    expect(builds).toHaveLength(1);
    expect(builds[0]?.downloads).toHaveLength(4);
  });

  it('splits two pushes hours apart into two builds, newest first', () => {
    const builds = toChannelBuilds(
      rolling('canary', [
        asset('kroma-0.1.38.3482831-x86_64.spk', '2026-08-15T15:22:51Z'),
        asset('kroma-0.1.38.3482901-x86_64.spk', '2026-08-15T16:33:42Z'),
        asset('kroma-0.1.39.3490258-x86_64.spk', '2026-08-20T19:14:56Z'),
      ]),
    );

    expect(builds.map((b) => b.version)).toEqual([
      '0.1.39.3490258',
      '0.1.38.3482901',
      '0.1.38.3482831',
    ]);
  });

  it('drops the sidecars a rolling tag carries beside its installers', () => {
    const builds = toChannelBuilds(
      rolling('canary', [
        asset('kroma-0.1.39.3490258-x86_64.spk', '2026-08-20T19:14:56Z'),
        asset('kroma-0.1.39.3490258-x86_64.spk.info.json', '2026-08-20T19:14:56Z'),
      ]),
    );

    expect(builds[0]?.downloads.map((d) => d.name)).toEqual(['kroma-0.1.39.3490258-x86_64.spk']);
  });

  it('lists no build for a run that left nothing installable', () => {
    expect(
      toChannelBuilds(rolling('canary', [asset('canary-manifest.json', '2026-08-21T03:58:35Z')])),
    ).toEqual([]);
  });

  it('tells files that name no version apart by their upload, or by the release they are on', () => {
    const builds = toChannelBuilds(
      rolling('canary', [
        asset('kroma-canary-x86_64.spk', null),
        asset('kroma-canary-x86_64.spk', '2026-08-15T15:22:51Z'),
      ]),
    );

    expect(builds).toMatchObject([
      { version: null, builtAt: '2026-08-15T15:22:51.000Z' },
      { version: null, builtAt: new Date(PUBLISHED).toISOString() },
    ]);
  });

  it('drops a file that nothing dates', () => {
    const undated = rolling('canary', [asset('kroma-0.1.39-x86_64.spk', null)], null);

    expect(toChannelBuilds(undated)).toEqual([]);
  });

  it('lists no build when the tag does not exist', () => {
    expect(toChannelBuilds(undefined)).toEqual([]);
  });
});

describe('toCanaryBuilds', () => {
  it('collects every rolling tag into one list, newest build first', () => {
    const builds = toCanaryBuilds([
      rolling('canary', [
        ...CANARY_RUN,
        asset('kroma-0.1.39.3490258-x86_64.spk', '2026-08-20T19:14:56Z'),
        asset('kroma-0.1.38.3482831-x86_64.spk', '2026-08-15T15:22:51Z'),
      ]),
      rolling('desktop-latest', [
        asset('KROMA_0.1.39-3490257_aarch64.dmg', '2026-08-20T19:01:15Z'),
      ]),
      rolling('steamdeck-latest', [
        asset('KROMA-0.1.41-3700000-x86_64.AppImage', '2026-12-30T10:00:00Z'),
        asset('install-KROMA.sh', '2026-12-30T10:00:00Z'),
        asset('latest.json', '2026-12-30T10:00:00Z'),
      ]),
    ]);

    expect(builds.map((b) => b.version)).toEqual([
      '0.1.41-3700000',
      '0.1.39-canary.20260821',
      '0.1.39.3490258',
      '0.1.39-3490257',
      '0.1.38.3482831',
    ]);
  });

  it('offers the televisions the canary cut of the fleet carries', () => {
    const [newest] = toCanaryBuilds([rolling('canary', CANARY_RUN)]);

    expect(newest?.downloads.map((d) => d.target)).toEqual(
      expect.arrayContaining(['androidtv', 'tizen', 'webos']),
    );
  });

  it('answers with no build when the feed carries no rolling tag', () => {
    expect(toCanaryBuilds([])).toEqual([]);
  });
});
