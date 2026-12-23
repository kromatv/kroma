import { COVERAGE, type Reading, STRENGTH, type TextRange } from './text-reading';
import { isSeparator, type ReadText, type Word } from './text-words';

const SHORTEST_SCATTER = 3;
const WIDEST_SCATTER = 3;

/** The query as the first letters of words, in order: `mj` for "Mises à jour". */
function readInitials(needle: string, words: readonly Word[]): Reading | null {
  if (words.length < needle.length) {
    return null;
  }
  const ranges: TextRange[] = [];
  for (const { text, start } of words) {
    if (text.startsWith(needle.charAt(ranges.length))) {
      ranges.push([start, start + 1]);
    }
    if (ranges.length === needle.length) {
      return { score: STRENGTH.initials, ranges };
    }
  }
  return null;
}

function compactStrength(compact: string, needle: string): number {
  if (compact === needle) {
    return STRENGTH.wholeText;
  }
  return compact.startsWith(needle) ? STRENGTH.textPrefix : STRENGTH.inside;
}

function keptPositions(chars: readonly string[]): number[] {
  const kept: number[] = [];
  chars.forEach((char, at) => {
    if (!isSeparator(char)) {
      kept.push(at);
    }
  });
  return kept;
}

/** The query run together across the separators of the text: `parefeu` for "pare-feu". */
function readCompact(needle: string, { chars, folded }: ReadText): Reading | null {
  const kept = keptPositions(chars);
  const compact = kept.map((at) => folded[at]).join('');
  const index = compact.indexOf(needle);
  if (index < 0) {
    return null;
  }
  const from = Number(kept[index]);
  const to = Number(kept[index + needle.length - 1]) + 1;
  return { score: compactStrength(compact, needle), ranges: [[from, to]] };
}

function lettersFrom(start: number, needle: string, folded: readonly string[]): number[] {
  const hits = [start];
  let last = start;
  for (const char of needle.slice(1)) {
    last = folded.indexOf(char, last + 1);
    if (last < 0) {
      break;
    }
    hits.push(last);
  }
  return hits;
}

function scatterFrom(start: number, needle: string, folded: readonly string[]): Reading | null {
  const hits = lettersFrom(start, needle, folded);
  const span = (hits.at(-1) ?? start) - start + 1;
  if (hits.length < needle.length || span > needle.length * WIDEST_SCATTER) {
    return null;
  }
  return {
    score: STRENGTH.scattered + COVERAGE * (needle.length / span),
    ranges: hits.map((at) => [at, at + 1]),
  };
}

/** The letters of the query in order, spread out from the first letter of a word. */
function readScattered(needle: string, { folded, words }: ReadText): Reading | null {
  if (needle.length < SHORTEST_SCATTER) {
    return null;
  }
  let best: Reading | null = null;
  for (const { text, start } of words) {
    const reading = text.startsWith(needle.charAt(0)) ? scatterFrom(start, needle, folded) : null;
    if (reading && reading.score > (best?.score ?? 0)) {
      best = reading;
    }
  }
  return best;
}

export { readCompact, readInitials, readScattered };
