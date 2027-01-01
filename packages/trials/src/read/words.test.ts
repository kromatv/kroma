import { expect, it } from 'vitest';
import { fakePrograms } from '../programs.fixture';
import {
  readFootWords,
  readLargeWords,
  readLines,
  readNumber,
  readSmallWords,
  readTopWords,
  readWords,
} from './words';

function row(sure: number, text: string): string {
  return ['5', 1, 1, 1, 1, 1, 100, 40, 20, 10, sure, text].join('\\t');
}

it('keeps the words it is sure of, with their middle', () => {
  fakePrograms({
    tesseract: `printf 'level\\n${row(96, 'Paper')}\\n${row(12, 'Bqats')}\\n${row(95, ' ')}\\n'`,
  });

  expect(readWords('screen.png')).toEqual([{ text: 'Paper', x: 110, y: 45 }]);
});

it('reads large letters at half their size', () => {
  const asked = fakePrograms({ convert: ':', tesseract: ':' });

  readLargeWords('screen.png');

  expect(asked()).toEqual([
    'convert screen.png -alpha off -colorspace Gray -negate -resize 50% screen.png.changed.png',
    'tesseract screen.png.changed.png - --psm 11 tsv',
  ]);
});

it('reads small letters at twice their size', () => {
  const asked = fakePrograms({ convert: ':', tesseract: ':' });

  readSmallWords('screen.png');

  expect(asked()[0]).toContain('-resize 200%');
});

it('reads the largest number again, alone', () => {
  const asked = fakePrograms({
    convert: ':',
    tesseract: `case "$*" in *whitelist*) echo 5816;; *) printf 'level\\n${row(96, '9816')}\\n';; esac`,
  });

  expect(readNumber('screen.png')).toBe('5816');
  expect(asked()[1]).toBe(
    'convert screen.png -alpha off -crop 30x20+95+35 +repage -colorspace Gray -negate screen.png.changed.png',
  );
});

it('reads no number where there is none', () => {
  fakePrograms({ tesseract: `printf 'level\\n${row(96, 'Paper')}\\n'` });

  expect(readNumber('screen.png')).toBe('');
});

it('reads the foot of a picture on its own', () => {
  const asked = fakePrograms({ convert: ':', tesseract: ':' });

  readFootWords('screen.png');

  expect(asked()[0]).toBe(
    'convert screen.png -alpha off -gravity south -crop 100%x45%+0+0 +repage screen.png.changed.png',
  );
});

it('reads the top of a picture on its own, and is less sure of it', () => {
  const asked = fakePrograms({
    convert: ':',
    tesseract: `printf 'level\\n${row(29, 'paper')}\\n'`,
  });

  expect(readTopWords('screen.png').map(({ text }) => text)).toEqual(['paper']);
  expect(asked()[0]).toBe(
    'convert screen.png -alpha off -gravity north -crop 100%x12%+0+0 +repage screen.png.changed.png',
  );
});

it('puts the words of a line together, and measures it', () => {
  const rows = [
    ['5', 1, 1, 1, 1, 1, 100, 40, 20, 10, 96, 'Paper'],
    ['5', 1, 1, 1, 1, 2, 130, 38, 30, 12, 95, 'Boats'],
    ['5', 1, 2, 1, 1, 1, 10, 90, 20, 10, 95, 'Play'],
  ].map((cells) => cells.join('\\t'));
  fakePrograms({ tesseract: `printf 'level\\n${rows.join('\\n')}\\n'` });

  expect(readLines('screen.png')).toEqual([
    { text: 'Paper Boats', place: { x: 100, y: 38, width: 60, height: 12 } },
    { text: 'Play', place: { x: 10, y: 90, width: 20, height: 10 } },
  ]);
});
