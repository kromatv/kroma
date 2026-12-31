import { setTimeout as delay } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShellCall } from '../shell.fixture';
import { main } from './desktop-feed-command';

const { shell, repo } = await vi.hoisted(() => import('../shell-and-repo.fixture'));

vi.mock('bun', () => ({ $: shell.$ }));
vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn(async () => {}) }));

const APP = 'KROMA-0.1.41-3700000-x64-setup.exe';
const IDENTITY = ['--tag', 'windows-latest', '--version', '0.1.41-3700000', '--sha', 'abc123'];
const WINDOWS = ['--platform', 'windows-x86_64'];

const publish = (...flags: string[]) =>
  main(['publish', ...IDENTITY, ...flags, repo.at('release')]);

const EDIT = 'gh release edit windows-latest-staging';
const RETIRE = 'gh release delete windows-latest --cleanup-tag --yes';

const failing = (times: number, command: string) => {
  let left = times;
  return (call: ShellCall) => ({
    exitCode: call.command.startsWith(command) && left-- > 0 ? 1 : 0,
  });
};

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

    const [forget, create, upload, staged, retire, live] = releases();
    expect(forget).toBe('gh release delete windows-latest-staging --cleanup-tag --yes');
    expect(create).toContain('--title KROMA for Windows --notes The native app');
    expect(upload).toMatch(new RegExp(`${APP} ${APP}\\.sig \\S+latest\\.json$`));
    expect(staged).toBe('gh release view windows-latest-staging');
    expect(retire).toBe(RETIRE);
    expect(live).toContain('--tag windows-latest --draft=false');
  });

  it('tries again while GitHub still holds the tag it just deleted', async () => {
    shell.reply = failing(2, EDIT);

    await publish(...WINDOWS);

    expect(releases().filter((command) => command.startsWith(EDIT))).toHaveLength(3);
    expect(releases().filter((command) => command === RETIRE)).toHaveLength(3);
    expect(vi.mocked(delay).mock.calls).toEqual([[5000], [10_000]]);
  });

  it('never deletes the live release once nothing waits to replace it', async () => {
    shell.reply = failing(1, 'gh release view windows-latest-staging');

    await publish(...WINDOWS);

    expect(releases()).not.toContain(RETIRE);
  });

  it('says where the files wait when the update never goes live', async () => {
    shell.reply = failing(5, EDIT);

    await expect(publish(...WINDOWS)).rejects.toThrow(
      'windows-latest serves no update: its files wait on the draft windows-latest-staging',
    );
    expect(vi.mocked(delay)).toHaveBeenCalledTimes(4);
  });

  it('publishes a file the feed does not name beside the update', async () => {
    await publish(...WINDOWS, '--attach', 'KROMA.dmg');

    expect(releases()[2]).toMatch(/latest\.json KROMA\.dmg$/);
  });

  it('refuses to publish without a platform it was told to serve', async () => {
    await expect(publish(...WINDOWS, '--platform', 'darwin-aarch64')).rejects.toThrow(
      'no bundle for darwin-aarch64',
    );
    expect(shell.commands()).toEqual([]);
  });
});
