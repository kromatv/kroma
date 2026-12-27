import { beforeEach, describe, expect, it, vi } from 'vitest';
import { filesSince, heading, manifestVersion } from './history';

const { answers } = vi.hoisted(() => ({ answers: new Map<string, string>() }));

vi.mock('node:child_process', () => ({
  execFileSync: (_: string, args: string[]) =>
    answers.get(args[0] ?? '') ?? expect.unreachable(`unexpected: ${args.join(' ')}`),
}));

function repository(tag: string, manifest: string, ...subjects: string[]): void {
  answers.set('rev-parse', 'false\n');
  answers.set('api', '');
  answers.set('describe', `${tag}\n`);
  answers.set('log', subjects.map((subject) => `sha\x1f${subject}\x1f\x1e`).join('\n'));
  answers.set('show', `[package]\nname = "kroma-server"\nversion = "${manifest}"\n`);
}

beforeEach(() => answers.clear());

describe('heading', () => {
  it('is the release the commits make once the manifest is behind', () => {
    repository('v1.2.0', '1.2.0', 'fix: a', 'chore: b');

    expect(heading()).toMatchObject({ last: '1.2.0', version: '1.3.0' });
  });

  it('is the version the manifest names when that one is ahead', () => {
    repository('v0.1.41', '1.0.0', 'feat: a');

    expect(heading().version).toBe('1.0.0');
  });

  it('is the last release when nothing since is releasable', () => {
    repository('v1.2.0', '1.2.0', 'docs: a');

    expect(heading().version).toBe('1.2.0');
  });
});

describe('manifestVersion', () => {
  it('refuses a manifest with no version', () => {
    answers.set('show', '[package]\nname = "kroma-server"\n');

    expect(() => manifestVersion('v1.2.0')).toThrow(/no version at v1\.2\.0/);
  });
});

describe('filesSince', () => {
  it('lists the changed files, a name with a space included', () => {
    answers.set('diff', 'README.md\0docs/a b.md\0');

    expect(filesSince('v1.2.0')).toEqual(['README.md', 'docs/a b.md']);
  });
});
