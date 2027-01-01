import type { Place } from '../apps/phone';
import { run } from '../run';

const SURE = 40;

/** A word read in a picture, and where its middle is. */
export interface Word {
  readonly text: string;
  readonly x: number;
  readonly y: number;
}

/** A line read in a picture, and the rectangle it fills. */
export interface Line {
  readonly text: string;
  readonly place: Place;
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

/** `readWords` for the foot of a picture alone, where large letters above would hide small ones. */
export function readFootWords(picture: string): Word[] {
  const foot = ['-gravity', 'south', '-crop', '100%x45%+0+0', '+repage'];
  return wordsIn(changed(picture, foot));
}

function resized(picture: string, size: string): string {
  return changed(picture, ['-colorspace', 'Gray', '-negate', '-resize', size]);
}

function changed(picture: string, how: readonly string[]): string {
  const other = `${picture}.changed.png`;
  run('convert', [picture, ...how, other]);
  return other;
}

/** The lines a person reads in the PNG at `picture`, each with the rectangle it fills. */
export function readLines(picture: string): Line[] {
  const lines = new Map<string, string[][]>();
  for (const word of rowsOf(picture)) {
    const line = word.slice(2, 5).join();
    lines.set(line, [...(lines.get(line) ?? []), word]);
  }
  return [...lines.values()].map((words) => {
    const [x, y] = [6, 7].map((side) => Math.min(...words.map((word) => Number(word[side]))));
    const ends = (side: number) =>
      Math.max(...words.map((word) => Number(word[side]) + Number(word[side + 2])));
    return {
      text: words.map((word) => word[11]?.trim()).join(' '),
      place: { x: x ?? 0, y: y ?? 0, width: ends(6) - (x ?? 0), height: ends(7) - (y ?? 0) },
    };
  });
}

function rowsOf(picture: string): string[][] {
  return run('tesseract', [picture, '-', '--psm', '11', 'tsv'])
    .split('\n')
    .slice(1)
    .map((line) => line.split('\t'))
    .filter((cells) => Number(cells[10]) > SURE && (cells[11] ?? '').trim() !== '');
}

function wordsIn(picture: string): Word[] {
  return rowsOf(picture).map(([, , , , , , left, top, width, height, , text = '']) => ({
    text: text.trim(),
    x: Number(left) + Number(width) / 2,
    y: Number(top) + Number(height) / 2,
  }));
}
