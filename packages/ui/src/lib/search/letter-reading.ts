import { COVERAGE, rangeOf, type Reading, STRENGTH, type TextRange } from './text-reading';
import type { Letters } from './text-words';

const SHORTEST_SCATTER = 3;
const WIDEST_SCATTER = 3;

/** The query as the first letters of words, in order: `mj` for "Mises à jour". */
function readInitials(needle: string, words: readonly Letters[]): Reading | null {
  if (words.length < needle.length) {
    return null;
  }
  const ranges: TextRange[] = [];
  for (const word of words) {
    if (word.text.startsWith(needle.charAt(ranges.length))) {
      ranges.push(rangeOf(word, 0, 1));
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

function runTogether(words: readonly Letters[]): Letters {
  return { text: words.map(({ text }) => text).join(''), at: words.flatMap(({ at }) => at) };
}

/** The query run together across the separators of the text: `parefeu` for "pare-feu". */
function readCompact(needle: string, words: readonly Letters[]): Reading | null {
  const compact = runTogether(words);
  const from = compact.text.indexOf(needle);
  return from < 0
    ? null
    : {
        score: compactStrength(compact.text, needle),
        ranges: [rangeOf(compact, from, needle.length)],
      };
}

function lettersFrom(start: number, needle: string, text: string): number[] {
  const hits = [start];
  let last = start;
  for (const char of needle.slice(1)) {
    last = text.indexOf(char, last + 1);
    if (last < 0) {
      break;
    }
    hits.push(last);
  }
  return hits;
}

function scatterFrom(start: number, needle: string, letters: Letters): Reading | null {
  const hits = lettersFrom(start, needle, letters.text);
  const ranges = hits.map((at) => rangeOf(letters, at, 1));
  const found = new Set(ranges.map(([from]) => from));
  const span = Math.max(...ranges.map(([, to]) => to)) - Math.min(...found);
  if (hits.length < needle.length || span > found.size * WIDEST_SCATTER) {
    return null;
  }
  return { score: STRENGTH.scattered + COVERAGE * (found.size / span), ranges };
}

/** The letters of the query in order, spread out from the first letter of a word. */
function readScattered(needle: string, words: readonly Letters[]): Reading | null {
  if (needle.length < SHORTEST_SCATTER) {
    return null;
  }
  const letters = runTogether(words);
  let best: Reading | null = null;
  let start = 0;
  for (const { text } of words) {
    const reading = text.startsWith(needle.charAt(0)) ? scatterFrom(start, needle, letters) : null;
    if (reading && reading.score > (best?.score ?? 0)) {
      best = reading;
    }
    start += text.length;
  }
  return best;
}

export { readCompact, readInitials, readScattered };
