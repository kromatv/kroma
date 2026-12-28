import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShellCall } from '../shell.fixture';
import { TempRoot } from '../temp-root.fixture';
import { changelog, sectionOf } from './changelog';

const { shell } = await vi.hoisted(() => import('../shell-and-repo.fixture'));

vi.mock('bun', () => ({ $: shell.$ }));

const PULL = 'https://github.com/kromatv/kroma/pull';

function history(tags: readonly string[], titles: Record<string, readonly string[]>) {
  shell.reply = ({ command }: ShellCall) => {
    if (command.startsWith('git tag')) {
      return { stdout: tags.join('\n') };
    }
    return { stdout: (titles[command.split(' ').at(-1) ?? ''] ?? []).join('\n') };
  };
}

const repo = new TempRoot();

beforeEach(() => {
  shell.reset();
  repo.empty();
  repo.write({ 'docs/modules/breaking-changes.md': '# What breaks\n' });
});

const note = (version: string) => `## ${version}\n\nSince ${version}.\n`;

const release = (titles: readonly string[], notes: readonly string[] = []) => ({
  version: '0.1.41',
  titles,
  notes,
});

describe('sectionOf', () => {
  it('groups what a module sees by kind, the breaking changes first', () => {
    const section = sectionOf(
      release([
        'feat(sdk): run the tests of a page (#12)',
        'perf(kit): draw a row once (#11)',
        'fix(cli): print the address (#10)',
        'feat(modules)!: name every point (#9)',
        'fix(sdk): resolve the types',
      ]),
    );

    expect(section).toBe(
      [
        '## 0.1.41',
        '',
        '### Breaking',
        '',
        `- name every point ([#9](${PULL}/9))`,
        '',
        '### New',
        '',
        `- run the tests of a page ([#12](${PULL}/12))`,
        '',
        '### Fixed',
        '',
        `- print the address ([#10](${PULL}/10))`,
        '- resolve the types',
        '',
        '### Faster',
        '',
        `- draw a row once ([#11](${PULL}/11))`,
        '',
      ].join('\n'),
    );
  });

  it('leaves out other scopes, other types and a title with no scope', () => {
    const section = sectionOf(
      release(['feat(player): a button', 'docs(sdk): the guide', 'fix: a typo', '']),
    );

    expect(section).toBe('');
  });

  it('says how to adapt after the titles, even when no title breaks anything', () => {
    const notes = ['`gap` is gone.', '`tone` is gone.'];

    const titled = sectionOf(release(['feat(kit)!: one gap everywhere'], notes));
    const alone = sectionOf(release(['feat(player): a button'], notes));

    const told = '`gap` is gone.\n\n`tone` is gone.\n';
    expect(titled).toBe(`## 0.1.41\n\n### Breaking\n\n- one gap everywhere\n\n${told}`);
    expect(alone).toBe(`## 0.1.41\n\n### Breaking\n\n${told}`);
  });
});

describe('changelog', () => {
  it('lists the releases since the SDK is on npm, the one in preparation first', async () => {
    history(['v0.1.37', 'v0.1.38', 'v0.1.39', 'v0.1.40', 'v0.1.40-rc.1', 'vendor-libva-1'], {
      'v0.1.38..v0.1.39': ['feat(sdk): the first'],
      'v0.1.39..v0.1.40': ['feat(player): a button'],
      'v0.1.40..HEAD': ['fix(cli): the next'],
    });

    const text = await changelog(repo.path, '0.1.41-canary.5');

    expect(text.match(/^## .*$/gm)).toEqual(['## 0.1.41', '## 0.1.39']);
    expect(text).toMatch(/^# Changelog\n\n/);
    expect(shell.calls.map((call) => call.cwd)).toEqual(Array(4).fill(repo.path));
  });

  it('has no section for a release built at its own tag', async () => {
    history(['v0.1.38', 'v0.1.39'], { 'v0.1.38..v0.1.39': ['feat(sdk): the first'] });

    const text = await changelog(repo.path, '0.1.39');

    expect(text.match(/^## .*$/gm)).toEqual(['## 0.1.39']);
  });

  it('puts a note under the release it came with, and a later one under the next', async () => {
    history(['v0.1.38', 'v0.1.39', 'v0.1.40'], {});
    repo.write({
      'docs/modules/breaking-changes.md': ['0.3.0', '0.2.0', '0.1.40', '0.1.39', '0.1.38']
        .map(note)
        .join('\n'),
    });

    const text = await changelog(repo.path, '0.2.0-canary.1');

    expect(text.match(/^(## .*|Since .*)$/gm)).toEqual([
      '## 0.2.0',
      'Since 0.3.0.',
      'Since 0.2.0.',
      '## 0.1.40',
      'Since 0.1.40.',
      '## 0.1.39',
      'Since 0.1.39.',
    ]);
  });

  it('refuses a clone without the release tags', async () => {
    history([], {});

    await expect(changelog(repo.path, '0.1.41')).rejects.toThrow('fetch them');
  });
});
