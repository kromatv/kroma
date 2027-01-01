import { expect, it } from 'vitest';
import { fakePrograms } from '../programs.fixture';
import { readLargeWords, readSmallWords, readWords } from './words';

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
    'convert screen.png -colorspace Gray -negate -resize 50% screen.png.resized.png',
    'tesseract screen.png.resized.png - --psm 11 tsv',
  ]);
});

it('reads small letters at twice their size', () => {
  const asked = fakePrograms({ convert: ':', tesseract: ':' });

  readSmallWords('screen.png');

  expect(asked()[0]).toContain('-resize 200%');
});
