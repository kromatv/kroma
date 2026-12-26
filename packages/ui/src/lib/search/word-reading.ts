import { editDistance } from './edit-distance';
import { COVERAGE, rangeOf, type Reading, STRENGTH, type TextRange } from './text-reading';
import type { Letters } from './text-words';

const TYPO_STEP = 10;
const OUT_OF_ORDER = 6;
const STILL_TYPING = 5;

interface Landing {
  word: Letters;
  reading: Reading;
}

const wholeRange = (word: Letters): TextRange => rangeOf(word, 0, word.text.length);

function wholeWord(term: string, word: Letters): Reading | null {
  return word.text === term ? { score: STRENGTH.wholeWord, ranges: [wholeRange(word)] } : null;
}

function wordPrefix(term: string, word: Letters): Reading | null {
  if (!word.text.startsWith(term)) {
    return null;
  }
  return {
    score: STRENGTH.wordPrefix + COVERAGE * (term.length / word.text.length),
    ranges: [rangeOf(word, 0, term.length)],
  };
}

function insideWord(term: string, word: Letters): Reading | null {
  const at = term.length > 1 ? word.text.indexOf(term) : -1;
  if (at < 0) {
    return null;
  }
  return { score: STRENGTH.inside, ranges: [rangeOf(word, at, term.length)] };
}

function typosAllowed(term: string): number {
  if (term.length < 4) {
    return 0;
  }
  return term.length <= 8 ? 1 : 2;
}

function typosIn(term: string, word: string): number {
  const whole = editDistance(term, word);
  return term.length < STILL_TYPING
    ? whole
    : Math.min(whole, editDistance(term, word.slice(0, term.length)));
}

function mistypedWord(term: string, word: Letters): Reading | null {
  const allowed = typosAllowed(term);
  if (allowed === 0 || !word.text.startsWith(term.charAt(0))) {
    return null;
  }
  const typos = typosIn(term, word.text);
  if (typos > allowed) {
    return null;
  }
  return { score: STRENGTH.typo - TYPO_STEP * (typos - 1), ranges: [wholeRange(word)] };
}

function readWord(term: string, word: Letters): Reading | null {
  return (
    wholeWord(term, word) ??
    wordPrefix(term, word) ??
    insideWord(term, word) ??
    mistypedWord(term, word)
  );
}

function bestLanding(
  term: string,
  words: readonly Letters[],
  taken: ReadonlySet<Letters>,
): Landing | null {
  let best: Landing | null = null;
  for (const word of words) {
    const reading = taken.has(word) ? null : readWord(term, word);
    if (reading && reading.score > (best?.reading.score ?? 0)) {
      best = { word, reading };
    }
  }
  return best;
}

function inOrder(words: Iterable<Letters>): boolean {
  const starts = [...words].flatMap(({ at }) => at.slice(0, 1));
  return starts.every((start, at) => start >= (starts[at - 1] ?? 0));
}

/** Every term landing on a word of its own, in any order, or `null` when one lands nowhere. */
export function readWords(terms: readonly string[], words: readonly Letters[]): Reading | null {
  const taken = new Set<Letters>();
  const ranges: TextRange[] = [];
  let score = 0;
  for (const term of terms) {
    const landing = bestLanding(term, words, taken);
    if (!landing) {
      return null;
    }
    taken.add(landing.word);
    score += landing.reading.score;
    ranges.push(...landing.reading.ranges);
  }
  return { score: score / terms.length - (inOrder(taken) ? 0 : OUT_OF_ORDER), ranges };
}
