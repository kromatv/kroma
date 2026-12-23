import { readCompact, readInitials, readScattered } from './letter-reading';
import { COVERAGE, joinedRanges, type Reading, STRENGTH } from './text-reading';
import { queryTerms, type ReadText, readText } from './text-words';
import { readWords } from './word-reading';

/** How well a query answered a text, and which characters of the text it found. */
type TextMatch = Reading;

interface TextMatchOptions {
  strict?: boolean;
}

interface Query {
  terms: readonly string[];
  needle: string;
  strict: boolean;
}

function strongestReading({ terms, needle, strict }: Query, text: ReadText): Reading | null {
  const compact = readCompact(needle, text.words);
  if (compact && compact.score >= STRENGTH.textPrefix) {
    return compact;
  }
  const words = readWords(terms, text.words);
  if (words || strict) {
    return words ?? compact;
  }
  return readInitials(needle, text.words) ?? compact ?? readScattered(needle, text.words);
}

/**
 * How well `query` answers `text`, or `null` when it does not, tried from the strongest
 * reading to the weakest: the whole text, then every word of the query landing on a word
 * in any order, by whole word, by prefix, inside one, or with a typo, then initials, then
 * the query run together across separators, then scattered letters. Case and accents are
 * ignored throughout. An empty query answers anything, with a score of 0.
 */
function matchText(
  text: string,
  query: string,
  { strict = false }: TextMatchOptions = {},
): TextMatch | null {
  const terms = queryTerms(query);
  if (terms.length === 0) {
    return { score: 0, ranges: [] };
  }
  const needle = terms.join('');
  const read = readText(text);
  const found = strongestReading({ terms, needle, strict }, read);
  if (!found) {
    return null;
  }
  const share = Math.min(1, needle.length / read.size);
  return { score: found.score + COVERAGE * share, ranges: joinedRanges(found.ranges) };
}

export type { TextMatch, TextMatchOptions };
export { matchText };
