import type { Source } from '#site/lib/developers/scenes';

/** What is said about some lines of a file. */
export interface Note {
  says: () => string;
  /** Which of the sources the lines are in. */
  file: number;
  /** What the lines hold. */
  marks: readonly string[];
}

export interface Picture {
  src: string;
  alt: () => string;
}

/** Code that is explained line by line. */
export interface Walk {
  id: string;
  label: () => string;
  body: () => string;
  sources: () => Source[];
  notes: readonly Note[];
  /** The guide that says more, by its file in `docs/modules`. */
  guide?: string;
  /** Where all of the code is, when the page shows a part. */
  whole?: string;
  picture?: Picture;
}

export interface NotedLine {
  /** The note this line belongs to, by its place in the list. */
  note?: number;
  /** Whether it is the first line of that note, which carries its number. */
  isFirst: boolean;
}

/** For each line of the source `file`, the note that speaks of it. */
export function notedLines(code: string, notes: readonly Note[], file: number): NotedLine[] {
  const seen = new Set<number>();
  return code.split('\n').map((line) => {
    const note = notes.findIndex(
      (one) => one.file === file && one.marks.some((mark) => line.includes(mark)),
    );
    if (note < 0) {
      return { isFirst: false };
    }
    const isFirst = !seen.has(note);
    seen.add(note);
    return { note, isFirst };
  });
}

/** Scrolls `within` so that `line` can be read, when it cannot be already. */
export function revealLine(line: HTMLElement, within: HTMLElement) {
  const top = line.offsetTop;
  const bottom = top + line.offsetHeight * 2;
  if (top < within.scrollTop || bottom > within.scrollTop + within.clientHeight) {
    within.scrollTop = Math.max(0, top - within.clientHeight / 3);
  }
}
