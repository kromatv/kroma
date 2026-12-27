import { describe, expect, it } from 'vitest';
import { type Commit, parseCommit } from './commits';
import { highest, nextPatch, nextVersion } from './next-version';

const commits = (...subjects: string[]): Commit[] =>
  subjects.flatMap((subject) => parseCommit('sha', subject) ?? []);

describe('nextVersion', () => {
  it.each(['feat: a', 'fix: a', 'perf: a'])('makes the next minor of "%s"', (subject) => {
    expect(nextVersion('0.1.41', commits(subject))).toBe('0.2.0');
    expect(nextVersion('1.2.3', commits(subject))).toBe('1.3.0');
  });

  it('leaves the major to whoever chooses it, a breaking change included', () => {
    expect(nextVersion('1.9.0', commits('fix: a', 'refactor!: b'))).toBe('1.10.0');
  });

  it('releases nothing for maintenance alone', () => {
    expect(nextVersion('1.2.0', commits('chore: a', 'ci(test): b', 'docs: c'))).toBeNull();
  });

  it('refuses a version that is not a triplet', () => {
    expect(() => nextVersion('0.1.39-rc1', [])).toThrow(/not X\.Y\.Z/);
  });
});

describe('nextPatch', () => {
  it('raises the last number alone', () => {
    expect(nextPatch('0.1.41', commits('fix: a'))).toBe('0.1.42');
    expect(nextPatch('1.2.0', commits('fix: a', 'perf: b'))).toBe('1.2.1');
  });

  it('releases nothing for maintenance alone', () => {
    expect(nextPatch('1.2.0', commits('docs: a'))).toBeNull();
  });
});

describe('highest', () => {
  it('compares each part as a number', () => {
    expect(highest('1.9.0', '1.10.0')).toBe('1.10.0');
    expect(highest('1.2.0', '0.42.7')).toBe('1.2.0');
    expect(highest('1.2.1', '1.2.0')).toBe('1.2.1');
    expect(highest('1.2.0', '1.2.0')).toBe('1.2.0');
  });
});
