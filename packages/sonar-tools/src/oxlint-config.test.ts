import { describe, expect, it } from 'vitest';
import { borrowedRules, type MirrorSources, mirrorConfig } from './oxlint-config';

const ignore = (id: string, ruleKey: string, file: string): [string, string][] => [
  [`sonar.issue.ignore.multicriteria.${id}.ruleKey`, ruleKey],
  [`sonar.issue.ignore.multicriteria.${id}.resourceKey`, file],
];

const mirror = (over: Partial<MirrorSources> = {}) =>
  mirrorConfig({
    active: new Map(),
    native: [],
    props: new Map(),
    ignorePatterns: [],
    ...over,
  });

const native = [
  { key: 'S3776', rule: 'sonarjs/cognitive-complexity', severity: ['error', 15] },
  { key: 'S100', rule: 'sonarjs/a-name', severity: 'error' },
];

describe('mirrorConfig', () => {
  it('lists the rules in order, those borrowed from another plugin included', () => {
    const active = new Map([
      ['S7776', {}],
      ['S3863', {}],
      ['S1', {}],
    ]);

    const { rules } = mirror({ active, native });

    expect(Object.entries(rules)).toEqual([
      ['import/no-duplicates', 'error'],
      ['sonarjs/a-name', 'error'],
      ['sonarjs/cognitive-complexity', ['error', 15]],
      ['unicorn/prefer-set-has', 'error'],
    ]);
    expect(borrowedRules(active)).toEqual(['import/no-duplicates', 'unicorn/prefer-set-has']);
  });

  it('ignores what the scanner does, as far as oxlint reads it, each path once', () => {
    const props = new Map([
      ['sonar.test.inclusions', '**/*.test.ts,dist/**'],
      ['sonar.exclusions', 'vendor/**,a.mjs,docs/*.md,b.tsx,c.css'],
    ]);

    const { ignorePatterns } = mirror({ props, ignorePatterns: ['dist/**'] });

    expect(ignorePatterns).toEqual(['dist/**', '**/*.test.ts', 'vendor/**', 'a.mjs', 'b.tsx']);
  });

  it('carries each suppression over, one entry a file', () => {
    const props = new Map<string, string>([
      ['sonar.issue.ignore.multicriteria', 'one,two,three,css,other,nowhere'],
      ...ignore('one', 'typescript:S3776', 'z.ts'),
      ...ignore('two', 'javascript:S3863', 'z.ts'),
      ...ignore('three', 'typescript:S100', 'a.ts'),
      ...ignore('css', 'css:S100', 'a.css'),
      ...ignore('other', 'typescript:S9999', 'b.ts'),
      ['sonar.issue.ignore.multicriteria.nowhere.ruleKey', 'typescript:S100'],
    ]);

    const { overrides } = mirror({ native, props });

    expect(overrides).toEqual([
      { files: ['a.ts'], rules: { 'sonarjs/a-name': 'off' } },
      {
        files: ['z.ts'],
        rules: { 'sonarjs/cognitive-complexity': 'off', 'import/no-duplicates': 'off' },
      },
    ]);
  });
});
