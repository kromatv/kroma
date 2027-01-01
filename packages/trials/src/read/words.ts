import { run } from '../run';

const SURE = 40;

/** A word read in a picture, and where its middle is. */
export interface Word {
  readonly text: string;
  readonly x: number;
  readonly y: number;
}

/** What a person reads in the PNG at `picture`, line by line. */
export function readWords(picture: string): Word[] {
  return wordsIn(picture);
}

/** `readWords` for a line of large letters, which are read better at half their size. */
export function readLargeWords(picture: string): Word[] {
  return wordsIn(resized(picture, '50%'));
}

/** `readWords` for letters so small that they are read better at twice their size. */
export function readSmallWords(picture: string): Word[] {
  return wordsIn(resized(picture, '200%'));
}

function resized(picture: string, size: string): string {
  const other = `${picture}.resized.png`;
  run('convert', [picture, '-colorspace', 'Gray', '-negate', '-resize', size, other]);
  return other;
}

function wordsIn(picture: string): Word[] {
  const table = run('tesseract', [picture, '-', '--psm', '11', 'tsv']);
  return table
    .split('\n')
    .slice(1)
    .map((line) => line.split('\t'))
    .filter((cells) => Number(cells[10]) > SURE && (cells[11] ?? '').trim() !== '')
    .map(([, , , , , , left, top, width, height, , text = '']) => ({
      text: text.trim(),
      x: Number(left) + Number(width) / 2,
      y: Number(top) + Number(height) / 2,
    }));
}
