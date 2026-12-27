import { createHighlighter, type ThemeRegistration } from 'shiki';
import { z } from 'zod';
import type { CodeWord, WordKind } from '../src/lib/code-words.ts';

const KINDS: readonly { kind: WordKind; colour: string; scope: string[] }[] = [
  {
    kind: 'comment',
    colour: '#000001',
    scope: ['comment', 'punctuation.definition.comment'],
  },
  {
    kind: 'keyword',
    colour: '#000002',
    scope: ['keyword', 'storage', 'variable.language'],
  },
  {
    kind: 'string',
    colour: '#000003',
    scope: ['string', 'punctuation.definition.string', 'constant.character.escape'],
  },
  {
    kind: 'type',
    colour: '#000004',
    scope: ['entity.name.type', 'support.type', 'support.class', 'entity.name.namespace'],
  },
  {
    kind: 'call',
    colour: '#000005',
    scope: ['entity.name.function', 'support.function', 'meta.function-call entity.name.function'],
  },
  {
    kind: 'number',
    colour: '#000006',
    scope: ['constant.numeric', 'constant.language', 'support.constant'],
  },
  {
    kind: 'flag',
    colour: '#000007',
    scope: [
      'support.type.property-name',
      'support.type.property-name punctuation.definition.string',
      'entity.other.attribute-name',
      'meta.attribute.rust',
      'entity.name.tag',
    ],
  },
];

const KIND_OF = new Map<string | undefined, WordKind>(
  KINDS.map(({ kind, colour }) => [colour, kind]),
);

const THEME: ThemeRegistration = {
  name: 'kroma-kinds',
  type: 'dark',
  fg: '#000000',
  bg: '#ffffff',
  settings: [
    ...KINDS.map(({ colour, scope }) => ({ scope, settings: { foreground: colour } })),
    { scope: ['keyword.operator'], settings: { foreground: '#000000' } },
  ],
};

/** The endings of the files the page shows. */
export const Ending = z.enum(['rs', 'tsx', 'ts', 'json', 'sql', 'toml']);

function joined(words: readonly CodeWord[]): CodeWord[] {
  const line: CodeWord[] = [];
  for (const word of words) {
    const last = line.at(-1);
    if (last && (last.kind === word.kind || word.text.trim() === '')) {
      last.text += word.text;
    } else {
      line.push({ ...word });
    }
  }
  return line;
}

/** Cuts source code into lines of words, each of the kind that gives it its colour. */
export async function sourceHighlighter() {
  const highlighter = await createHighlighter({ themes: [THEME], langs: Ending.options });
  return (code: string, lang: z.infer<typeof Ending>): CodeWord[][] =>
    highlighter.codeToTokensBase(code, { lang, theme: THEME, tokenizeTimeLimit: 0 }).map((line) =>
      joined(
        line.map(({ content, color }) => ({
          text: content,
          kind: KIND_OF.get(color) ?? 'plain',
        })),
      ),
    );
}
