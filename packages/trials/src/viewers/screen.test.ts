import type { ScreenRow } from '@kromatv/client/diagnostics';
import { expect, it } from 'vitest';
import { filmSecondOf, stopsOf, textsOf } from './screen';

const BOX = { x: 10, y: 20, width: 100, height: 40 };

function row(name: string, given: Partial<ScreenRow> = {}): ScreenRow {
  return { name, depth: 0, box: BOX, props: {}, ...given };
}

function screen(rows: ScreenRow[]) {
  return { fibers: rows.length, truncated: false, rows };
}

it('names a stop by its label, or by the texts drawn inside it', () => {
  const rows = [
    row('Focusable', { props: { label: 'Play' }, focused: true }),
    row('Focusable', { props: { selected: true } }),
    row('Text', { depth: 1, props: { children: 'Paper' } }),
    row('Text', { depth: 2, props: { children: 'Boats' } }),
    row('Text', { props: { children: 'Outside' } }),
  ];

  expect(stopsOf(screen(rows))).toEqual([
    { label: 'Play', box: BOX, focused: true, chosen: false },
    { label: 'Paper Boats', box: BOX, focused: false, chosen: true },
  ]);
});

it('stops on nothing that has no place on screen', () => {
  expect(stopsOf(screen([row('Focusable', { box: null }), row('View')]))).toEqual([]);
});

it('reads the texts in the window only', () => {
  const rows = [
    row('Text', { props: { children: 'Seen' } }),
    row('Text', { props: { children: 'Below' }, box: { ...BOX, y: 1080 } }),
    row('Text', { props: { children: 'Left' }, box: { ...BOX, x: -100 } }),
    row('Text', { props: { children: 'Nowhere' }, box: null }),
    row('Text', { props: { children: 3 } }),
  ];

  expect(textsOf(screen(rows))).toEqual(['Seen']);
});

it('reads the second of the film off the player, its controls hidden or not', () => {
  const bar = row('SeekBar', { props: { cur: 396.5, dur: 600 }, box: null });

  expect(filmSecondOf(screen([row('Text'), bar]))).toBe(396.5);
  expect(filmSecondOf(screen([row('Text')]))).toBeUndefined();
});
