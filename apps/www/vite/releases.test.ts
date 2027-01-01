import { build, createLogger, runnerImport } from 'vite';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const publishedReleases = vi.hoisted(() =>
  vi.fn<(api: string, count: number) => Promise<unknown[]>>(),
);

vi.mock('./published.ts', () => ({ publishedReleases }));

import { releasesPlugin } from './releases.ts';

const MODULE = 'virtual:kroma-releases';
const API = 'https://api.github.com/repos/kromatv/kroma';

const release = (tag: string, ...names: string[]) => ({
  tag_name: tag,
  prerelease: false,
  published_at: '2026-12-02T07:16:00Z',
  html_url: `https://github.com/kromatv/kroma/releases/tag/${tag}`,
  assets: names.map((name) => ({
    name,
    size: 1024,
    browser_download_url: `https://github.com/kromatv/kroma/releases/download/${tag}/${name}`,
    digest: null,
    created_at: '2026-12-02T07:16:00Z',
  })),
});

const served = async (warnings: string[] = []) => {
  const { module } = await runnerImport(MODULE, {
    configFile: false,
    customLogger: { ...createLogger('silent'), warn: (message) => warnings.push(message) },
    plugins: [releasesPlugin()],
  });
  return module;
};

const built = () =>
  build({
    configFile: false,
    logLevel: 'silent',
    build: { write: false, rolldownOptions: { input: MODULE } },
    plugins: [releasesPlugin()],
  });

beforeEach(() => {
  publishedReleases.mockReset();
  publishedReleases.mockResolvedValue([
    release('v0.1.38', 'KROMA_0.1.38_aarch64.dmg'),
    release('v0.1.39', 'KROMA_0.1.39_aarch64.dmg'),
  ]);
});

describe('releasesPlugin', () => {
  it('serves every release, and the newest one by itself', async () => {
    const module = await served();

    expect(module).toMatchObject({
      releases: [{ version: '0.1.39' }, { version: '0.1.38' }],
      release: { version: '0.1.39' },
      canary: [],
    });
  });

  it('serves no app that closes as it opens', async () => {
    publishedReleases.mockResolvedValue([
      release('v0.1.40', 'KROMA_0.1.40_aarch64.dmg', 'KROMA-mobile-0.1.40.apk'),
    ]);

    const module = await served();

    expect(module).toMatchObject({ release: { downloads: [{ target: 'macos' }] } });
  });

  it('asks for a few versions in dev and for all of them in a build', async () => {
    await served();
    await built();

    expect(publishedReleases.mock.calls).toEqual([
      [API, 5],
      [API, Infinity],
    ]);
  });

  it('offers no download in dev when GitHub does not answer, and says so', async () => {
    const warnings: string[] = [];
    publishedReleases.mockRejectedValue(new Error('api.github.com answered 403'));

    const module = await served(warnings);

    expect(module).toMatchObject({ releases: [], release: null, canary: [] });
    expect(warnings.join()).toContain('offering no downloads: api.github.com answered 403');
  });

  it('stops the build when GitHub does not answer', async () => {
    publishedReleases.mockRejectedValue(new Error('api.github.com answered 403'));

    await expect(built()).rejects.toThrow('Releases unavailable: api.github.com answered 403');
  });

  it('stops the build when nothing was released', async () => {
    publishedReleases.mockResolvedValue([]);

    await expect(built()).rejects.toThrow('published no vX.Y.Z release');
  });

  it('stops the build when the newest release lost a platform', async () => {
    publishedReleases.mockResolvedValue([
      release('v0.1.38', 'KROMA_0.1.38_aarch64.dmg', 'KROMA_0.1.38_amd64.deb'),
      release('v0.1.39', 'KROMA_0.1.39_aarch64.dmg'),
    ]);

    await expect(built()).rejects.toThrow('v0.1.39 carries no file for linux-deb');
  });
});
