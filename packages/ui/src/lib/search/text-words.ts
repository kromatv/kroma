const SEPARATOR = /[\s\-_./:,;'’·()[\]+&]/;
const MARKS = /[\u0300-\u036f]/g;

/** Letters as the matcher compares them, and for each the character of the text it
 * comes from: 한 is three letters, all of one character. */
interface Letters {
  text: string;
  at: readonly number[];
}

/** A text as the matcher reads it: how many letters it takes, separators included, and
 * its words. */
interface ReadText {
  size: number;
  words: readonly Letters[];
}

function fold(char: string): string {
  return char.normalize('NFD').replace(MARKS, '').toLowerCase();
}

const isSeparator = (char: string) => SEPARATOR.test(char);

const isCapital = (char: string) => char !== char.toLowerCase();

function startsWord(char: string, before: string): boolean {
  if (isSeparator(char)) {
    return false;
  }
  return isSeparator(before) || (isCapital(char) && !isCapital(before));
}

function placesOfWords(chars: readonly string[]): number[][] {
  const words: number[][] = [];
  chars.forEach((char, at) => {
    if (startsWord(char, chars[at - 1] ?? ' ')) {
      words.push([at]);
    } else if (!isSeparator(char)) {
      words.at(-1)?.push(at);
    }
  });
  return words;
}

function lettersAt(places: readonly number[], folded: readonly string[]): Letters {
  const each = places.map((at) => ({ at, letters: String(folded[at]) }));
  return {
    text: each.map(({ letters }) => letters).join(''),
    at: each.flatMap(({ at, letters }) => Array.from({ length: letters.length }, () => at)),
  };
}

function readText(text: string): ReadText {
  const chars = Array.from(text);
  const folded = chars.map(fold);
  return {
    size: folded.join('').length,
    words: placesOfWords(chars)
      .map((places) => lettersAt(places, folded))
      .filter((word) => word.text),
  };
}

/** The words of a query as the matcher reads them: lower-cased, with no accents. */
function queryTerms(query: string): string[] {
  return Array.from(query, fold).join('').split(new RegExp(SEPARATOR, 'g')).filter(Boolean);
}

export type { Letters, ReadText };
export { queryTerms, readText };
