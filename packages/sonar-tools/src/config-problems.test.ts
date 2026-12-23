import { describe, expect, it } from 'vitest';
import { configProblems } from './config-problems';

const FILES = ['apps/www/src/a.ts', 'packages/ui/src/a.ts', 'packages/ui/src/b.tsx'];

const suppression = (id: string, resourceKey: string) =>
  [
    `sonar.issue.ignore.multicriteria=${id}`,
    `sonar.issue.ignore.multicriteria.${id}.resourceKey=${resourceKey}`,
  ].join('\n');

describe('configProblems', () => {
  it('has nothing to say when every pattern still matches', () => {
    const text = [
      'sonar.exclusions=apps/**,packages/ui/src/a.ts',
      'sonar.coverage.exclusions=packages/ui/',
      suppression('one', 'packages/**/*.tsx'),
    ].join('\n');

    expect(configProblems(text, FILES)).toEqual([]);
  });

  it('names a pattern that matches no file, and the list it sits in', () => {
    const text = 'sonar.coverage.exclusions=packages/gone/**,packages/ui/src/c.ts,packages/u';

    const problems = configProblems(text, FILES);

    expect(problems).toHaveLength(3);
    expect(problems[0]).toBe(
      "sonar.coverage.exclusions: 'packages/gone/**' matches no file, so it silently does nothing. Repoint or delete it.",
    );
  });

  it('lets a pattern that guards against build output match nothing', () => {
    expect(configProblems('sonar.exclusions=**/dist/**,**/*.p12', FILES)).toEqual([]);
  });

  it('names a pattern another one already covers', () => {
    const text = 'sonar.cpd.exclusions=packages/**,packages/ui/src/a.ts,apps/www';

    expect(configProblems(text, FILES)).toEqual([
      "sonar.cpd.exclusions: 'packages/ui/src/a.ts' is redundant, fully covered by 'packages/**'.",
    ]);
  });

  it('never holds one list against another', () => {
    const text = 'sonar.exclusions=packages/**\nsonar.cpd.exclusions=packages/ui/src/a.ts';

    expect(configProblems(text, FILES)).toEqual([]);
  });

  it('names a suppression whose file has gone', () => {
    expect(configProblems(suppression('one', 'packages/gone.ts '), FILES)).toEqual([
      "multicriteria 'one': resourceKey 'packages/gone.ts' matches no file, so the rule is no longer suppressed.",
    ]);
  });

  it('names a suppression that points at nothing', () => {
    const text = 'sonar.issue.ignore.multicriteria=one,two\n';

    expect(configProblems(text, FILES)).toEqual([
      "multicriteria 'one' is declared but has no resourceKey.",
      "multicriteria 'two' is declared but has no resourceKey.",
    ]);
  });
});
