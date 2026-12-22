import { extname } from 'node:path';

interface Rule {
  id: string;
  what: string;
  test: RegExp;
}

const RULES: readonly Rule[] = [
  {
    // Only a LITERAL pattern: `replace(/[^\x20-\x7E]/g, '')` has no string
    // form and Sonar leaves it alone.
    id: 'typescript:S7781',
    what: 'prefer String#replaceAll() over a global String#replace() with a literal pattern',
    test: /\.replace\(\/(?:[^\\/[\]().*+?{}|^$\n]|\\[^sSdDwWbBnrtu\n])+\/g\s*,/,
  },
  {
    id: 'typescript:S7758',
    what: 'prefer String#codePointAt() over String#charCodeAt()',
    test: /\.charCodeAt\(/,
  },
  {
    id: 'typescript:S7758',
    what: 'prefer String.fromCodePoint() over String.fromCharCode()',
    test: /String\.fromCharCode\(/,
  },
  {
    id: 'typescript:S8786',
    what: 'super-linear regex: an unanchored trailing-run strip backtracks at every position',
    test: /\/=\+\$\//,
  },
];

const EXTS = new Set(['.ts', '.tsx', '.mts', '.cts']);

// Sonar analyses tests under a different profile and does not raise these
// rules there.
const IS_TEST = /\.(test|spec)\.[cm]?tsx?$/;

// This file necessarily contains every pattern it hunts for, so it cannot
// scan itself.
const SELF = 'packages/sonar-tools/src/sonar-patterns.ts';

/** Whether Sonar holds `file` to these rules: a hand-written TypeScript source that is no test. */
export function isScanned(file: string): boolean {
  return (
    file !== SELF && EXTS.has(extname(file)) && !file.endsWith('.gen.ts') && !IS_TEST.test(file)
  );
}

const IS_COMMENT = /^\s*(\/\/|\*|\/\*)/;

/** Each line of `text` Sonar would raise, as `<file>:<line>  <rule>  <what to do>`. */
export function likelyIssues(file: string, text: string): string[] {
  return text
    .split('\n')
    .flatMap((line, i) =>
      IS_COMMENT.test(line)
        ? []
        : RULES.filter((rule) => rule.test.test(line)).map(
            (rule) => `${file}:${i + 1}  ${rule.id}  ${rule.what}`,
          ),
    );
}
