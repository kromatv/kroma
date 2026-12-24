// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import { LESSONS } from './lessons';
import { SMALL_MODULES } from './small-modules';
import { type Note, notedLines, revealLine, type Walk } from './walk';

const says = () => 'a sentence';
const noteOf = (file: number, ...marks: string[]): Note => ({ says, file, marks });

const missed = ({ sources, notes }: Walk) => {
  const read = sources();
  return notes.flatMap(({ file, marks }) =>
    marks.filter((mark) => !read[file]?.code.includes(mark)),
  );
};

const unnumbered = ({ sources, notes }: Walk) => {
  const read = sources();
  const numbered = new Set(
    read.flatMap(({ code }, file) =>
      notedLines(code, notes, file).flatMap(({ note, isFirst }) => (isFirst ? [note] : [])),
    ),
  );
  return notes.map((_, index) => index).filter((index) => !numbered.has(index));
};

const boxOf = (sizes: Partial<HTMLElement>) =>
  Object.defineProperties(
    document.createElement('div'),
    Object.fromEntries(Object.entries(sizes).map(([name, value]) => [name, { value }])),
  );

describe('the pieces the page explains', () => {
  it.each([...LESSONS, ...SMALL_MODULES])('$id speaks only of lines its code has', (walk) => {
    expect(missed(walk)).toEqual([]);
    expect(unnumbered(walk)).toEqual([]);
  });

  it('has each piece once', () => {
    const ids = [...LESSONS, ...SMALL_MODULES].map(({ id }) => id);

    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('notedLines', () => {
  it('numbers the first line of a note, and gives every line to one note', () => {
    const notes = [noteOf(0, 'keep', 'kept'), noteOf(1, 'use'), noteOf(0, 'keep a')];

    expect(notedLines('use kroma\nkeep a film\nkept', notes, 0)).toEqual([
      { isFirst: false },
      { note: 0, isFirst: true },
      { note: 0, isFirst: false },
    ]);
  });
});

describe('revealLine', () => {
  it.each([
    { at: 100, before: 0, after: 0, what: 'leaves a line that can be read' },
    { at: 900, before: 0, after: 800, what: 'goes down to a line under the window' },
    { at: 40, before: 500, after: 0, what: 'goes up to a line above it' },
  ])('$what', ({ at, before, after }) => {
    const line = boxOf({ offsetTop: at, offsetHeight: 20 });
    const within = boxOf({ clientHeight: 300 });
    within.scrollTop = before;

    revealLine(line, within);

    expect(within.scrollTop).toBe(after);
  });
});
