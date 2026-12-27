import { beforeEach, describe, expect, it, vi } from 'vitest';
import { breaksBetween } from './breaks';
import { breaks } from './breaks-command';
import type { Break } from './refusals';

const { shell, repo } = await vi.hoisted(() => import('../../shell-and-repo.fixture'));

vi.mock('bun', () => ({ $: shell.$ }));
vi.mock('../../root', () => ({ root: repo.path }));
vi.mock('./breaks');
vi.mock('../smoke-author', () => ({
  tarballIn: (out: string) => `${out}/sdk.tgz`,
  installRunner: async () => {},
  createModule: async () => '/project',
}));

const LOST: Break = { entry: '@kromatv/ui/kit', name: 'Chip', about: ['Chip'], says: 'is gone' };

const versions = { '0.1.40': {}, '0.1.41': {}, '0.2.0': {} };

const against = (ref: string) => breaks({ out: '/staged', ref });

beforeEach(() => {
  shell.reset();
  repo.empty();
  repo.write({ 'docs/modules/breaking-changes.md': '## 0.3.0\n\n`Chip` is gone.\n' });
  vi.stubGlobal('fetch', async () => Response.json({ versions }));
  vi.mocked(breaksBetween).mockResolvedValue([LOST]);
});

describe('breaks', () => {
  it('compares the staged SDK with the newest release, both installed in one module', async () => {
    const log = vi.spyOn(console, 'log').mockReturnValue();

    await against('main');

    expect(shell.calls).toMatchObject([
      { command: 'bun add released-sdk@npm:@kromatv/sdk@0.2.0', cwd: '/project' },
    ]);
    expect(breaksBetween).toHaveBeenCalledWith(
      {
        released: '/project/node_modules/released-sdk',
        now: '/project/node_modules/@kromatv/sdk',
      },
      '/project',
    );
    expect(log).toHaveBeenCalledWith(
      'sdk breaks: 1 since 0.2.0, all explained in docs/modules/breaking-changes.md',
    );
  });

  it('refuses what no note explains', async () => {
    repo.write({ 'docs/modules/breaking-changes.md': '# What breaks\n' });

    await expect(against('main')).rejects.toThrow(
      /made for @kromatv\/sdk 0\.2\.0\. Keep them, or name them in .*:\n {2}@kromatv\/ui\/kit: Chip is gone/,
    );
  });

  it('refuses any break of a hotfix, against the last release of its line', async () => {
    await expect(against('release/0.1')).rejects.toThrow(
      /made for @kromatv\/sdk 0\.1\.41, which a hotfix may not do:\n {2}@kromatv\/ui\/kit: Chip is gone/,
    );
  });

  it('lets a hotfix that breaks nothing through', async () => {
    vi.spyOn(console, 'log').mockReturnValue();
    vi.mocked(breaksBetween).mockResolvedValue([]);

    await expect(against('release/0.1')).resolves.toBeUndefined();
  });
});
