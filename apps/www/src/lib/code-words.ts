export type CodeLanguage = 'shell' | 'yaml' | 'text';

/** What a word of a command or of a source file is, which gives it its colour. */
export type WordKind =
  | 'program'
  | 'flag'
  | 'name'
  | 'value'
  | 'comment'
  | 'keyword'
  | 'string'
  | 'type'
  | 'call'
  | 'number'
  | 'plain';

export interface CodeWord {
  text: string;
  kind: WordKind;
}

const PIECES = /\s+|#.*|\S+/g;
const NAME = /^[A-Z_]+$/;

const SHELL: readonly (readonly [RegExp, WordKind])[] = [
  [/^#/, 'comment'],
  [/^\\$/, 'comment'],
  [/^-/, 'flag'],
  [/^[A-Z_]+=$/, 'name'],
  [/[/:=\d]/, 'value'],
];

const YAML: readonly (readonly [RegExp, WordKind])[] = [
  [/^#/, 'comment'],
  [/^-$/, 'comment'],
  [/^[\w-]+:$/, 'flag'],
  [/\S/, 'value'],
];

function kindOf(text: string, kinds: typeof SHELL): WordKind | undefined {
  return kinds.find(([shape]) => shape.test(text))?.[1];
}

function withItsName(piece: string): string[] {
  const sign = piece.indexOf('=');
  if (sign < 1 || !NAME.test(piece.slice(0, sign))) {
    return [piece];
  }
  return [piece.slice(0, sign + 1), piece.slice(sign + 1)].filter(Boolean);
}

function wordsOf(line: string, kinds: typeof SHELL, otherwise: WordKind): CodeWord[] {
  const pieces = [...line.matchAll(PIECES)].flatMap(([piece]) => withItsName(piece));
  return pieces.map((text) => ({
    text,
    kind: text.trim() ? (kindOf(text, kinds) ?? otherwise) : 'plain',
  }));
}

/** What comes after an option is what the option is given. */
function given(words: CodeWord[]): CodeWord[] {
  const option = words.findIndex(({ kind }) => kind === 'flag');
  return words.map((word, index) =>
    option >= 0 && index > option && word.kind === 'program' ? { ...word, kind: 'value' } : word,
  );
}

/** The lines of a command or a file, each cut into the words that have a colour of their own. */
export function codeWords(code: string, language: CodeLanguage): CodeWord[][] {
  const lines = code.split('\n');
  if (language === 'text') {
    return lines.map((text) => [{ text, kind: 'plain' }]);
  }
  if (language === 'yaml') {
    return lines.map((line) => wordsOf(line, YAML, 'value'));
  }
  return lines.map((line, index) => {
    return given(wordsOf(line, SHELL, goesOn(lines, index) ? 'value' : 'program'));
  });
}

function goesOn(lines: readonly string[], index: number): boolean {
  return lines[index - 1]?.endsWith('\\') ?? false;
}

/** Whether a new command starts on each line. */
export function promptedLines(code: string): boolean[] {
  const lines = code.split('\n');
  return lines.map((line, index) => !goesOn(lines, index) && !line.startsWith('#'));
}

/** The words with only their first `count` characters shown, and the rest still in its place. */
export function typedWords(
  lines: readonly CodeWord[][],
  count: number,
): { shown: CodeWord[]; ahead: string }[] {
  let left = count;
  return lines.map((words) => {
    const line = words.map(({ text }) => text).join('');
    const room = Math.max(0, left);
    left -= line.length + 1;
    let start = 0;
    const shown = words.flatMap(({ text, kind }) => {
      const part = text.slice(0, Math.max(0, room - start));
      start += text.length;
      return part ? [{ text: part, kind }] : [];
    });
    return { shown, ahead: line.slice(room) };
  });
}
