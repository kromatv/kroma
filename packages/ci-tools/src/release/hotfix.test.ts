import { describe, expect, it } from 'vitest';
import { type Commit, parseCommit } from './commits';
import { hotfixVersion, lineOf, type SinceRelease } from './hotfix';

const commits = (...subjects: string[]): Commit[] =>
  subjects.flatMap((subject) => parseCommit('sha', subject) ?? []);

const since = (over: Partial<SinceRelease>): SinceRelease => ({
  last: '1.2.0',
  commits: commits('fix(mobile): open at launch'),
  files: ['clients/mobile/app/index.tsx'],
  ...over,
});

describe('lineOf', () => {
  it('reads the line a release branch keeps', () => {
    expect(lineOf('release/1.2')).toBe('1.2');
  });

  it.each(['main', 'fix/release-1.2', 'release/1.2.0', 'release/next', undefined])(
    'finds no line in %s',
    (branch) => {
      expect(lineOf(branch)).toBeNull();
    },
  );
});

describe('hotfixVersion', () => {
  it('is the patch after the last release of the line, below 1.0 as above it', () => {
    expect(hotfixVersion('1.2', since({}))).toBe('1.2.1');
    expect(hotfixVersion('0.1', since({ last: '0.1.41' }))).toBe('0.1.42');
  });

  it('is the last release again while nothing in it is releasable', () => {
    expect(hotfixVersion('1.2', since({ commits: commits('docs: say more') }))).toBe('1.2.0');
  });

  it.each(['1.3.0', '1.20.0', null])('refuses a branch whose last release is %s', (last) => {
    expect(() => hotfixVersion('1.2', since({ last }))).toThrow(/holds no v1\.2\.Z release/);
  });

  it.each(['feat(web): a new page', 'fix!: drop a route'])('refuses "%s"', (subject) => {
    expect(() => hotfixVersion('1.2', since({ commits: commits(subject) }))).toThrow(
      /carries fixes alone/,
    );
  });

  it.each([
    'server/crates/kroma-db/src/schema/steps/0024_next.sql',
    'server/crates/kroma-db/src/schema/steps.rs',
    'server/crates/kroma-db/src/schema/table_versions.json',
    'server/crates/kroma-engine/src/services/upgrade_tasks.rs',
  ])('refuses a change to %s', (file) => {
    expect(() => hotfixVersion('1.2', since({ files: ['README.md', file] }))).toThrow(
      /leaves the stored data as it is/,
    );
  });

  it('takes a fix beside the migrations', () => {
    const files = ['server/crates/kroma-db/src/schema/table_versions/tests.rs'];

    expect(hotfixVersion('1.2', since({ files }))).toBe('1.2.1');
  });
});
