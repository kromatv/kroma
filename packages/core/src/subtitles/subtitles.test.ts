import { describe, expect, it } from 'vitest';
import { cueTextAt, isTextSubtitle, parseVtt } from './subtitles';

describe('isTextSubtitle', () => {
  it('accepts known text codecs', () => {
    for (const c of ['subrip', 'srt', 'ass', 'ssa', 'mov_text', 'webvtt', 'vtt']) {
      expect(isTextSubtitle(c)).toBe(true);
    }
  });

  it('rejects image / unknown codecs', () => {
    expect(isTextSubtitle('pgs')).toBe(false);
    expect(isTextSubtitle('hdmv_pgs_subtitle')).toBe(false);
    expect(isTextSubtitle('dvd_subtitle')).toBe(false);
    expect(isTextSubtitle('')).toBe(false);
  });
});

function cue(text: string): string {
  return ['00:00:01.000 --> 00:00:02.000', text].join('\n');
}

describe('parseVtt', () => {
  it('parses cues, strips markup, and sorts by start time', () => {
    const raw = [
      'WEBVTT',
      '',
      '00:00:05.000 --> 00:00:07.000',
      'Second <i>cue</i>',
      '',
      '00:00:01.000 --> 00:00:02.500',
      'First {\\an8}line',
    ].join('\n');
    expect(parseVtt(raw)).toEqual([
      { start: 1, end: 2.5, text: 'First line' },
      { start: 5, end: 7, text: 'Second cue' },
    ]);
  });

  it('accepts a cue index line and MM:SS timestamps with comma millis', () => {
    // MM:SS, not HH:MM: 01:30 is 90 s.
    const raw = ['1', '01:30,000 --> 01:45,500', 'Hi'].join('\n');
    expect(parseVtt(raw)).toEqual([{ start: 90, end: 105.5, text: 'Hi' }]);
  });

  it('normalizes CRLF line endings', () => {
    const raw = 'WEBVTT\r\n\r\n00:00:00.000 --> 00:00:01.000\r\nHello';
    expect(parseVtt(raw)).toEqual([{ start: 0, end: 1, text: 'Hello' }]);
  });

  it('drops blocks with no timing line, empty text, or a non-positive span', () => {
    const raw = [
      'NOTE just a comment',
      '',
      '00:00:03.000 --> 00:00:03.000', // end == start → dropped
      'zero span',
      '',
      '00:00:04.000 --> 00:00:05.000',
      '<i></i>', // markup-only → empty text → dropped
      '',
      '00:00:06.000 --> 00:00:07.000',
      'kept',
    ].join('\n');
    expect(parseVtt(raw)).toEqual([{ start: 6, end: 7, text: 'kept' }]);
  });

  it('returns an empty list for empty / junk input', () => {
    expect(parseVtt('')).toEqual([]);
    expect(parseVtt('no cues here at all')).toEqual([]);
  });

  it('strips nested and unbalanced markup the way repeated tag removal would', () => {
    const raw = [cue('<<i>>a<b<c>d>e'), cue('1 > 0 {x{y}z} <open'), cue('a}b>c')].join('\n\n');

    const texts = parseVtt(raw).map((c) => c.text);

    expect(texts).toEqual(['ae', '1 > 0  <open', 'a}b>c']);
  });

  it('cleans a cue of a million nested brackets without stalling', () => {
    const depth = 500_000;
    const raw = cue(`${'<'.repeat(depth)}${'>'.repeat(depth)}kept`);

    const cues = parseVtt(raw);

    expect(cues).toEqual([{ start: 1, end: 2, text: 'kept' }]);
  });

  it('counts an unreadable timestamp field as zero instead of dropping the cue', () => {
    const raw = ['00:xx:05.000 --> 00:00:07.000', 'Still readable'].join('\n');
    expect(parseVtt(raw)).toEqual([{ start: 5, end: 7, text: 'Still readable' }]);
  });
});

const at = (cues: [start: number, end: number, text: string][], t: number) =>
  cueTextAt(
    cues.map(([start, end, text]) => ({ start, end, text })),
    t,
  );

describe('cueTextAt', () => {
  it('draws a cue from its first moment up to its last, and nothing between two', () => {
    const lines = [0, 1, 1.9, 2, 3, 4].map((t) =>
      at(
        [
          [1, 2, 'A'],
          [3, 4, 'B'],
        ],
        t,
      ),
    );

    expect(lines).toEqual(['', 'A', 'A', '', 'B', '']);
  });

  it('draws two cues that are on screen together, the later one on top', () => {
    const cues: [number, number, string][] = [
      [0, 10, 'EXIT'],
      [4, 6, 'Run!'],
    ];

    expect([3, 5, 7].map((t) => at(cues, t))).toEqual(['EXIT', 'Run!\nEXIT', 'EXIT']);
  });

  it('draws once a cue written several times, as a styled subtitle layers its outline', () => {
    expect(
      at(
        [
          [0, 2, 'Hello'],
          [0, 2, 'Hello'],
        ],
        1,
      ),
    ).toBe('Hello');
  });

  it('keeps the two that began first when a styled subtitle fills the screen', () => {
    expect(
      at(
        [
          [0, 9, 'Come here'],
          [1, 9, 'k'],
          [2, 9, 'r'],
        ],
        3,
      ),
    ).toBe('k\nCome here');
  });
});
