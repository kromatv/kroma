import { typeProperty } from '../core/tokens/css-palette.ts';
import { typeSpec } from '../core/tokens/typography.ts';
import { rule, type SheetEntry } from './sheet.ts';

const WORD_BREAK: Readonly<Record<string, string>> = {
  ko: 'keep-all',
  ja: 'auto-phrase',
};

const JOINED_LETTERS = ['ar'] as const;

const UNTRACKED: Readonly<Record<string, string>> = {
  letterSpacing: '0px',
  ...Object.fromEntries(
    Object.entries(typeSpec)
      .filter(([, spec]) => 'em' in spec)
      .map(([role]) => [typeProperty(role, 'spacing'), '0px']),
  ),
};

export const LANGUAGE: readonly SheetEntry[] = [
  ...Object.entries(WORD_BREAK).map(([code, wordBreak]) =>
    rule(`html:lang(${code})`, { wordBreak }),
  ),
  ...JOINED_LETTERS.map((code) => rule([`html:lang(${code})`, `html:lang(${code}) *`], UNTRACKED)),
];
