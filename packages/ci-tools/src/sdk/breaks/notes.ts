import type { Break } from './refusals';

/** Where the notes are written, from the root of the repository. */
export const NOTES = 'docs/modules/breaking-changes.md';

/** What one release of the SDK breaks, and how to adapt a module to it. */
export interface Note {
  version: string;
  text: string;
}

const HEADING = /^## (\d+\.\d+\.\d+)\n/;

/** Whether release `a` comes after release `b`. */
export function isAfter(a: string, b: string): boolean {
  return a.localeCompare(b, 'en', { numeric: true }) > 0;
}

/** The notes of `docs/modules/breaking-changes.md`, one for each `## X.Y.Z`. */
export function notesIn(markdown: string): Note[] {
  return markdown.split(/^(?=## )/m).flatMap((section) => {
    const version = HEADING.exec(section)?.[1];
    return version === undefined ? [] : [{ version, text: section.replace(HEADING, '').trim() }];
  });
}

// Every other piece between two marks is what the marks hold.
const between = (text: string, mark: string) =>
  text.split(mark).map((piece, at) => ({ piece, held: at % 2 === 1 }));

function codeIn(text: string): string[] {
  return between(text, '```').flatMap(({ piece, held }) =>
    held
      ? [piece]
      : between(piece, '`')
          .filter((inline) => inline.held)
          .map((inline) => inline.piece),
  );
}

function namesIn(notes: readonly Note[]): ReadonlySet<string> {
  const code = notes.flatMap(({ text }) => codeIn(text));
  return new Set(code.flatMap((written) => written.match(/[\w$]+/g) ?? []));
}

/** The breaks since `released` that no later note names, as code. */
export function unexplained(
  breaks: readonly Break[],
  notes: readonly Note[],
  released: string,
): Break[] {
  const names = namesIn(notes.filter(({ version }) => isAfter(version, released)));
  return breaks.filter(({ about }) => !about.every((word) => names.has(word)));
}
