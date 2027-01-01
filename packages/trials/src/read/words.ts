import type { Place } from '../apps/phone';
import { run } from '../run';

const SURE = 40;
const SURE_OF_ONE_LINE = 15;
const ONLY_DIGITS = ['-c', 'tessedit_char_whitelist=0123456789'];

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

/** `readWords` for the top of a picture alone, where a search shows what was typed. */
export function readTopWords(picture: string): Word[] {
  const top = ['-gravity', 'north', '-crop', '100%x12%+0+0', '+repage'];
  return wordsIn(changed(picture, top), SURE_OF_ONE_LINE);
}

/** The largest number in a picture, read on its own: in the whole of a page a "5" can look like a
 * "9". Empty when the picture shows no number. */
export function readNumber(picture: string): string {
  const [largest] = rowsOf(picture)
    .filter((cells) => /^\d{3,6}$/.test(cells[11]?.trim() ?? ''))
    .map((cells) => cells.slice(6, 10).map(Number))
    .sort(([, , , one = 0], [, , , two = 0]) => two - one);
  if (largest === undefined) {
    return '';
  }
  const [left = 0, top = 0, width = 0, height = 0] = largest;
  const room = Math.round(height / 2);
  const corner = [left, top].map((side) => Math.max(0, side - room)).join('+');
  const around = `${width + 2 * room}x${height + 2 * room}+${corner}`;
  const alone = changed(picture, ['-crop', around, '+repage', '-colorspace', 'Gray', '-negate']);
  return run('tesseract', [alone, '-', '--psm', '7', ...ONLY_DIGITS]).trim();
}

function resized(picture: string, size: string): string {
  return changed(picture, ['-colorspace', 'Gray', '-negate', '-resize', size]);
}

function changed(picture: string, how: readonly string[]): string {
  const other = `${picture}.changed.png`;
  run('convert', [picture, '-alpha', 'off', ...how, other]);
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

function rowsOf(picture: string, sure = SURE): string[][] {
  return run('tesseract', [picture, '-', '--psm', '11', 'tsv'])
    .split('\n')
    .slice(1)
    .map((line) => line.split('\t'))
    .filter((cells) => Number(cells[10]) > sure && (cells[11] ?? '').trim() !== '');
}

function wordsIn(picture: string, sure?: number): Word[] {
  return rowsOf(picture, sure).map(([, , , , , , left, top, width, height, , text = '']) => ({
    text: text.trim(),
    x: Number(left) + Number(width) / 2,
    y: Number(top) + Number(height) / 2,
  }));
}
