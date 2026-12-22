import { describe, expect, it } from 'vitest';
import { isScanned, likelyIssues } from './sonar-patterns';

const rulesOn = (line: string) =>
  likelyIssues('a.ts', line).map((issue) => /typescript:(S\d+)/.exec(issue)?.[1]);

describe('likelyIssues', () => {
  it('names the file, the line and what to do', () => {
    const text = 'const a = 1;\nconst b = text.charCodeAt(0);';

    expect(likelyIssues('packages/x/src/a.ts', text)).toEqual([
      'packages/x/src/a.ts:2  typescript:S7758  prefer String#codePointAt() over String#charCodeAt()',
    ]);
  });

  it('raises a global replace with a literal pattern, escaped or not', () => {
    expect(rulesOn("text.replace(/,/g, '')")).toEqual(['S7781']);
    expect(rulesOn(String.raw`text.replace(/\./g, '')`)).toEqual(['S7781']);
  });

  it.each([
    "text.replace(/,/, '')",
    String.raw`text.replace(/\s/g, '')`,
    "text.replace(/[a-z]/g, '')",
    "text.replace(/a+/g, '')",
  ])('leaves %s alone, which replaceAll has no string for', (line) => {
    expect(rulesOn(line)).toEqual([]);
  });

  it('raises every rule a line breaks', () => {
    const line = "String.fromCharCode(text.replace(/=+$/, '').charCodeAt(0))";

    expect(rulesOn(line)).toEqual(['S7758', 'S7758', 'S8786']);
  });

  it.each(['// text.charCodeAt(0)', '   * text.charCodeAt(0)', '  /* text.charCodeAt(0) */'])(
    'reads %s as a comment about the rule',
    (line) => {
      expect(rulesOn(line)).toEqual([]);
    },
  );
});

describe('isScanned', () => {
  it.each(['packages/x/src/a.ts', 'clients/web/src/b.tsx', 'c.mts', 'd.cts'])(
    'reads %s',
    (file) => {
      expect(isScanned(file)).toBe(true);
    },
  );

  it.each([
    '',
    'README.md',
    'a.js',
    'routeTree.gen.ts',
    'a.test.ts',
    'a.spec.tsx',
    'a.test.mts',
    'packages/sonar-tools/src/sonar-patterns.ts',
  ])('skips %j', (file) => {
    expect(isScanned(file)).toBe(false);
  });
});
