import type { CodeWord } from '#site/lib/code-words';
import type { SourceFile } from '#site/lib/developers/example-files';

export interface Excerpt {
  code: string;
  lines: CodeWord[][];
}

const indentOf = (line: string) => line.length - line.trimStart().length;
const CLOSES = /^\s*[}\])](?!.*[{[(]$)/;
const ATTRIBUTE = /^\s*#\[/;

function startOf(lines: readonly string[], anchor: string): number {
  const at = lines.findIndex((line) => line.includes(anchor));
  if (at < 0) {
    throw new Error(`No line holds ${anchor}`);
  }
  let first = at;
  while (ATTRIBUTE.test(lines[first - 1] ?? '')) {
    first -= 1;
  }
  return first;
}

function endOf(lines: readonly string[], anchor: string): number {
  const at = lines.findIndex((line) => line.includes(anchor));
  if (/[;,]$/.test(lines[at] ?? '')) {
    return at;
  }
  const indent = indentOf(lines[at] ?? '');
  const closing = lines.findIndex(
    (line, index) => index > at && indentOf(line) <= indent && CLOSES.test(line),
  );
  return closing < 0 ? at : closing;
}

function dedented(words: readonly CodeWord[], indent: number): CodeWord[] {
  const [first, ...rest] = words;
  return first ? [{ ...first, text: first.text.slice(indent) }, ...rest] : [];
}

/** The part of a file that starts on the line holding `anchor`, its attributes
 *  included, and ends where that line's bracket closes. */
export function excerpt(file: SourceFile, anchor: string): Excerpt {
  const text = file.code.split('\n');
  const start = startOf(text, anchor);
  const end = endOf(text, anchor) + 1;
  const indent = indentOf(text[start] ?? '');
  return {
    code: text
      .slice(start, end)
      .map((line) => line.slice(indent))
      .join('\n'),
    lines: file.lines.slice(start, end).map((words) => dedented(words, indent)),
  };
}
