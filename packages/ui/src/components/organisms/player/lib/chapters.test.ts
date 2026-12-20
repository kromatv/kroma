import { describe, expect, it } from 'vitest';
import type { Chapter } from '#ui/components/organisms/player/types';
import {
  chapterTitle,
  chapterTrack,
  currentChapter,
  currentChapterIndex,
  nameChapters,
  normalizeChapters,
} from './chapters';

const raw = (startMs: number, title = `c${startMs}`, kind?: Chapter['kind']): Chapter => ({
  startMs,
  endMs: 0,
  title,
  ...(kind ? { kind } : {}),
});

describe('normalizeChapters', () => {
  it('returns [] when there is nothing meaningful to segment', () => {
    expect(normalizeChapters(null, 1000)).toEqual([]);
    expect(normalizeChapters(undefined, 1000)).toEqual([]);
    expect(normalizeChapters([], 1000)).toEqual([]);
    expect(normalizeChapters([raw(0), raw(500)], 0)).toEqual([]);
    // A single chapter is not segmentable either.
    expect(normalizeChapters([raw(0)], 1000)).toEqual([]);
  });

  it('returns [] when filtering leaves fewer than two chapters to segment', () => {
    expect(normalizeChapters([raw(0), raw(1200), raw(4000)], 1000)).toEqual([]);
    expect(normalizeChapters([raw(0), raw(Number.NaN)], 1000)).toEqual([]);
  });

  it('sorts by start and gap-fills endMs to the next start / runtime', () => {
    const out = normalizeChapters([raw(600, 'b'), raw(0, 'a'), raw(300, 'c')], 1000);
    expect(out.map((c) => [c.startMs, c.endMs])).toEqual([
      [0, 300],
      [300, 600],
      [600, 1000],
    ]);
    expect(out.map((c) => c.title)).toEqual(['a', 'c', 'b']);
  });

  it('defaults a missing kind to "chapter" and preserves explicit kinds', () => {
    const out = normalizeChapters([raw(0), raw(500, 'credits', 'credits')], 1000);
    expect(out[0]?.kind).toBe('chapter');
    expect(out[1]?.kind).toBe('credits');
  });

  it('clamps starts into [0, durMs] and drops chapters at/after the runtime', () => {
    // startMs 1200 >= durMs(1000) is filtered out, leaving a single valid chapter.
    const out = normalizeChapters([raw(-200), raw(400), raw(1200)], 1000);
    expect(out.map((c) => c.startMs)).toEqual([0, 400]);
    expect(out[0]?.startMs).toBe(0); // negative start clamped up to 0
  });

  it('drops non-finite starts', () => {
    const out = normalizeChapters([raw(Number.NaN), raw(200), raw(700)], 1000);
    expect(out.map((c) => c.startMs)).toEqual([200, 700]);
  });
});

describe('currentChapterIndex', () => {
  const chapters = normalizeChapters([raw(0), raw(300), raw(600)], 1000);

  it('returns -1 when there are no chapters', () => {
    expect(currentChapterIndex([], 100)).toBe(-1);
  });

  it('finds the segment containing the position (inclusive of its start)', () => {
    expect(currentChapterIndex(chapters, 0)).toBe(0);
    expect(currentChapterIndex(chapters, 299)).toBe(0);
    expect(currentChapterIndex(chapters, 300)).toBe(1);
    expect(currentChapterIndex(chapters, 950)).toBe(2);
  });

  it('clamps a position before the first start to index 0', () => {
    expect(currentChapterIndex(chapters, -50)).toBe(0);
  });
});

describe('currentChapter', () => {
  const chapters = normalizeChapters([raw(0, 'intro'), raw(300, 'mid'), raw(600, 'end')], 1000);

  it('returns the chapter object at the position', () => {
    expect(currentChapter(chapters, 350)?.title).toBe('mid');
  });

  it('returns null when there are no chapters', () => {
    expect(currentChapter([], 10)).toBeNull();
  });
});

const intro = { kind: 'intro', startMs: 60_000, endMs: 150_000 } as const;
const credits = { kind: 'credits', startMs: 2_400_000, endMs: 2_580_000 } as const;
const DUR = 2_580_000;

describe('chapterTitle', () => {
  it.each([
    'Chapter 01',
    'Chapitre 3',
    'Kapitel 12',
    'Capítulo 4',
    'Глава 2',
    'チャプター1',
    'Chapter.05',
    '#3',
    '07',
    '00:05:12.000',
    '1:02:03',
    '  ',
  ])('drops %j, a name that only numbers or times the chapter', (title) => {
    expect(chapterTitle(title)).toBe('');
  });

  it('keeps a real name, trimmed', () => {
    expect(chapterTitle('  The heist ')).toBe('The heist');
    expect(chapterTitle(null)).toBe('');
  });

  it.each(['Act 2: The heist', 'Mission: 2', 'R2D2', 'Part 2 of 3'])(
    'keeps %j, a name that says more than a number',
    (title) => {
      expect(chapterTitle(title)).toBe(title);
    },
  );
});

describe('chapterTrack', () => {
  it('keeps the file chapters and marks the ones the markers cover', () => {
    const track = chapterTrack(
      [
        { startMs: 0, endMs: 0, title: 'Cold open' },
        { startMs: 60_000, endMs: 0, title: 'Chapter 2' },
        { startMs: 150_000, endMs: 0, title: 'The plan' },
        { startMs: 2_400_000, endMs: 0 },
      ],
      [intro, credits],
      DUR,
    );

    expect(track.fromFile).toBe(true);
    expect(track.chapters.map((c) => [c.title, c.kind])).toEqual([
      ['Cold open', 'chapter'],
      ['', 'intro'],
      ['The plan', 'chapter'],
      ['', 'credits'],
    ]);
  });

  it('cuts a file with no chapters where its markers start and end', () => {
    const track = chapterTrack([], [intro, credits], DUR);

    expect(track.fromFile).toBe(false);
    expect(track.chapters.map((c) => [c.startMs, c.endMs, c.kind])).toEqual([
      [0, 60_000, 'chapter'],
      [60_000, 150_000, 'intro'],
      [150_000, 2_400_000, 'chapter'],
      [2_400_000, DUR, 'credits'],
    ]);
  });

  it('leaves out a sliver shorter than a second, such as an intro that opens the file', () => {
    const track = chapterTrack(null, [{ kind: 'intro', startMs: 400, endMs: 90_000 }], DUR);

    expect(track.chapters.map((c) => c.kind)).toEqual(['intro', 'chapter']);
  });

  it('draws one plain bar with neither chapters nor markers, or before the runtime is known', () => {
    expect(chapterTrack(null, null, DUR).chapters).toEqual([]);
    expect(chapterTrack(null, [intro], 0).chapters).toEqual([]);
  });
});

describe('nameChapters', () => {
  const names = { intro: 'Intro', credits: 'Credits', numbered: (n: number) => `Chapter ${n}` };

  it('names an untitled file chapter by its kind, else by its number', () => {
    const track = chapterTrack(
      [
        { startMs: 0, endMs: 0 },
        { startMs: 60_000, endMs: 0 },
        { startMs: 150_000, endMs: 0, title: 'The plan' },
      ],
      [intro],
      DUR,
    );

    expect(nameChapters(track, names).map((c) => c.title)).toEqual([
      'Chapter 1',
      'Intro',
      'The plan',
    ]);
  });

  it('leaves the stretches the markers cut unnamed', () => {
    const track = chapterTrack([], [intro, credits], DUR);

    expect(nameChapters(track, names).map((c) => c.title)).toEqual(['', 'Intro', '', 'Credits']);
  });
});
