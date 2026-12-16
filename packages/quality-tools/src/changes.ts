export interface LineRange {
  start: number;
  end: number;
}

export interface ChangedFile {
  file: string;
  added: boolean;
  lines: LineRange[];
  renamedFrom?: string;
}

const FILE_HEADER = /^diff --git (.+)$/;
const RENAME_FROM = /^rename from (.+)$/;
const RENAME_TO = /^rename to (.+)$/;
const SOURCE = /^--- (.+)$/;
const TARGET = /^\+\+\+ (?:b\/(.+)|\/dev\/null)$/;
const HUNK = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/;
const WHOLE_FILE: LineRange = { start: 1, end: Number.MAX_SAFE_INTEGER };

function hunkRange(line: string): LineRange | undefined {
  const match = HUNK.exec(line);
  if (match === null) {
    return undefined;
  }
  const start = Number(match[1]);
  const count = match[2] === undefined ? 1 : Number(match[2]);
  return count === 0 ? undefined : { start, end: start + count - 1 };
}

interface DiffReader {
  files: ChangedFile[];
  added: boolean;
  renamedFrom?: string;
}

type LineStep = (line: string, reader: DiffReader) => boolean;

const group = (pattern: RegExp) => (line: string) => pattern.exec(line)?.[1];

const on =
  <T>(
    read: (line: string) => T | undefined,
    act: (found: T, reader: DiffReader) => void,
  ): LineStep =>
  (line, reader) => {
    const found = read(line);
    if (found !== undefined) {
      act(found, reader);
    }
    return found !== undefined;
  };

const STEPS: readonly LineStep[] = [
  on(group(FILE_HEADER), (_, reader) => {
    reader.renamedFrom = undefined;
  }),
  on(group(RENAME_FROM), (from, reader) => {
    reader.renamedFrom = from;
  }),
  on(group(RENAME_TO), (file, reader) => {
    reader.files.push({ file, added: false, lines: [], renamedFrom: reader.renamedFrom });
  }),
  on(group(SOURCE), (source, reader) => {
    reader.added = source === '/dev/null';
  }),
  on(group(TARGET), (file, reader) => {
    if (reader.renamedFrom === undefined) {
      reader.files.push({ file, added: reader.added, lines: [] });
    }
  }),
  on(hunkRange, (range, reader) => {
    reader.files.at(-1)?.lines.push(range);
  }),
];

/**
 * The files a `git diff -U0` adds or modifies, each with the lines it adds or
 * rewrites. A hunk that only deletes names no line: nothing is left there to
 * judge. A file the diff renames keeps the path it had, so it is measured
 * against its own past rather than read as new.
 */
export function parseDiff(diff: string): ChangedFile[] {
  const reader: DiffReader = { files: [], added: false };
  for (const line of diff.split('\n')) {
    STEPS.some((step) => step(line, reader));
  }
  return reader.files;
}

/** Where the base commit holds a changed file: its old path when the change renamed it. */
export const basePath = (change: ChangedFile): string => change.renamedFrom ?? change.file;

/** A file git does not track yet, as a change that adds every line of it. */
export const addedFile = (file: string): ChangedFile => ({
  file,
  added: true,
  lines: [WHOLE_FILE],
});

/** Whether a change adds or rewrites a line inside the span. */
export function touches(change: ChangedFile, span: LineRange): boolean {
  return change.lines.some((range) => range.start <= span.end && range.end >= span.start);
}
