import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { main } from './desktop-feed-command';

const { shell, repo } = await vi.hoisted(() => import('../shell-and-repo.fixture'));

vi.mock('bun', () => ({ $: shell.$ }));

const APP = 'KROMA-0.1.41-3700000-x64-setup.exe';
const IDENTITY = ['--tag', 'windows-latest', '--version', '0.1.41-3700000', '--sha', 'abc123'];
const WINDOWS = ['--platform', 'windows-x86_64'];

const publish = (...flags: string[]) =>
  main(['publish', ...IDENTITY, ...flags, repo.at('release')]);

const releases = () => shell.commands().map((command) => command.replaceAll(/\S*\/release\//g, ''));

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.stubEnv('GITHUB_STEP_SUMMARY', '');
  vi.stubEnv('GH_REPO', 'kromatv/kroma');
  repo.write({ [`release/${APP}`]: 'installer', [`release/${APP}.sig`]: 'signature\n' });
});

afterEach(() => {
  shell.reset();
  repo.empty();
});

describe('bun run ci desktop-feed publish', () => {
  it('prints the feed of a dry run and touches no release', async () => {
    await publish(...WINDOWS, '--dry-run');

    const printed = JSON.parse(String(vi.mocked(console.log).mock.calls[0]));
    expect(printed.version).toBe('0.1.41-3700000');
    expect(printed.platforms['windows-x86_64']).toEqual({
      signature: 'signature',
      url: `https://github.com/kromatv/kroma/releases/download/windows-latest/${APP}`,
    });
    expect(shell.commands()).toEqual([]);
  });

  it('stages the files and swaps them with the live release', async () => {
    await publish(...WINDOWS, '--title', 'KROMA for Windows', '--notes', 'The native app');

    const [forget, create, upload, retire, live] = releases();
    expect(forget).toBe('gh release delete windows-latest-staging --cleanup-tag --yes');
    expect(create).toContain('--title KROMA for Windows --notes The native app');
    expect(upload).toMatch(new RegExp(`${APP} ${APP}\\.sig \\S+latest\\.json$`));
    expect(retire).toBe('gh release delete windows-latest --cleanup-tag --yes');
    expect(live).toContain('--tag windows-latest --draft=false');
  });

  it('publishes a file the feed does not name beside the update', async () => {
    await publish(...WINDOWS, '--attach', 'KROMA.dmg');

    expect(releases()[2]).toMatch(/latest\.json KROMA\.dmg$/);
  });

  it('serves a feed that is already written, beside every other file', async () => {
    const own = '{ "version": "0.1.41-3700000" }';
    repo.write({ 'release/linux.json': own, 'release/KROMA.AppImage': 'app' });

    await publish('--feed', repo.at('release/linux.json'));

    const upload = releases()[2] ?? '';
    expect(upload).toContain('KROMA.AppImage');
    expect(upload).not.toContain('linux.json');
    expect(readFileSync(upload.split(' ').at(-1) ?? '', 'utf8')).toBe(own);
  });

  it('refuses to publish without a platform it was told to serve', async () => {
    await expect(publish(...WINDOWS, '--platform', 'darwin-aarch64')).rejects.toThrow(
      'no bundle for darwin-aarch64',
    );
    expect(shell.commands()).toEqual([]);
  });
});
