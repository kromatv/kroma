import { describe, expect, it } from 'vitest';
import { newestLines, queryLine, readLine, writeLines } from './query-lines';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;
const FILMS = queryLine({ key: ['films'], data: [{ title: 'A\tB\nC' }], at: NOW - DAY });

describe('kept answers as lines of text', () => {
  it('reads back an answer, tabs and line breaks included', () => {
    const [line] = newestLines(writeLines([FILMS]), NOW);

    expect(line && readLine(line)).toEqual({
      key: ['films'],
      data: [{ title: 'A\tB\nC' }],
      at: NOW - DAY,
    });
  });

  it('keeps the last answer of each read, newest first', () => {
    const again = queryLine({ key: ['films'], data: [], at: NOW });
    const shows = queryLine({ key: ['shows'], data: [], at: NOW - 1 });

    expect(newestLines(writeLines([FILMS, shows, again]), NOW)).toEqual([again, shows]);
  });

  it('moves the time of an answer that came again unchanged', () => {
    const again = { ...FILMS, at: NOW, body: '' };

    expect(newestLines(writeLines([FILMS, again]), NOW)).toEqual([{ ...FILMS, at: NOW }]);
  });

  it('never moves that time back', () => {
    const torn = { ...FILMS, at: 17, body: '' };

    expect(newestLines(writeLines([FILMS, torn]), NOW)).toEqual([FILMS]);
  });

  it('leaves out a time that belongs to no answer', () => {
    expect(newestLines(writeLines([{ ...FILMS, body: '' }]), NOW)).toEqual([]);
  });

  it('leaves out an answer older than three months', () => {
    const old = { ...FILMS, at: NOW - 90 * DAY - 1 };
    const last = { ...FILMS, hash: '["last"]', at: NOW - 90 * DAY };

    expect(newestLines(writeLines([old, last]), NOW)).toEqual([last]);
  });

  it('leaves out the one list of films and shows earlier versions read', () => {
    const retired = queryLine({ key: ['genreCatalogue'], data: [], at: NOW });

    expect(newestLines(writeLines([FILMS, retired]), NOW)).toEqual([FILMS]);
  });

  it('holds two thousand answers at most, the oldest going first', () => {
    const many = Array.from({ length: 2001 }, (_unused, at) =>
      queryLine({ key: [at], data: at, at: NOW - at }),
    );

    expect(newestLines(writeLines(many), NOW)).toEqual(many.slice(0, 2000));
  });

  it('answers nothing for a line cut short', () => {
    expect(readLine({ ...FILMS, body: '[{"title":' })).toBeNull();
    expect(readLine({ ...FILMS, hash: '["fil' })).toBeNull();
    expect(readLine({ ...FILMS, hash: '"films"' })).toBeNull();
  });
});
