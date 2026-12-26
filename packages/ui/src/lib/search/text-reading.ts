import type { Letters } from './text-words';

type TextRange = readonly [number, number];

/** One way a query answers a text: how strong it is, and what it found. */
interface Reading {
  score: number;
  ranges: readonly TextRange[];
}

/** How strong each reading is, from the whole text down to scattered letters. */
const STRENGTH = {
  wholeText: 320,
  textPrefix: 240,
  wholeWord: 170,
  wordPrefix: 130,
  initials: 105,
  inside: 70,
  typo: 50,
  scattered: 20,
} as const;

/** What a reading gains when it covers all of what it was found in. */
const COVERAGE = 12;

/** The characters that `count` letters come from, from the letter `from` on. */
function rangeOf({ at }: Letters, from: number, count: number): TextRange {
  const taken = at.slice(from, from + count);
  return [Math.min(...taken), Math.max(...taken) + 1];
}

function joinedRanges(ranges: readonly TextRange[]): TextRange[] {
  const joined: [number, number][] = [];
  for (const [from, to] of [...ranges].sort((a, b) => a[0] - b[0])) {
    const last = joined.at(-1);
    if (last && from <= last[1]) {
      last[1] = Math.max(last[1], to);
    } else {
      joined.push([from, to]);
    }
  }
  return joined;
}

export type { Reading, TextRange };
export { COVERAGE, joinedRanges, rangeOf, STRENGTH };
