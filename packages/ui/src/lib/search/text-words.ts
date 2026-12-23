const SEPARATOR = /[\s\-_./:,;'’·()[\]+&]/;
const MARKS = /[\u0300-\u036f]/g;

interface Word {
  text: string;
  start: number;
}

/** A text as the matcher reads it: its characters, the same lower-cased with no accents,
 * and its words. */
interface ReadText {
  chars: readonly string[];
  folded: readonly string[];
  words: readonly Word[];
}

function fold(char: string): string {
  return char.normalize('NFD').replace(MARKS, '').toLowerCase();
}

const isSeparator = (char: string) => SEPARATOR.test(char);

const isCapital = (char: string) => char !== char.toLowerCase();

function wordsOf(chars: readonly string[], folded: readonly string[]): Word[] {
  const words: Word[] = [];
  let text = '';
  let start = 0;
  const flush = () => {
    if (text) {
      words.push({ text, start });
    }
    text = '';
  };
  chars.forEach((char, at) => {
    if (isSeparator(char)) {
      return flush();
    }
    if (isCapital(char) && !isCapital(chars[at - 1] ?? 'A')) {
      flush();
    }
    if (!text) {
      start = at;
    }
    text += folded[at] ?? '';
  });
  flush();
  return words;
}

function readText(text: string): ReadText {
  const chars = Array.from(text);
  const folded = chars.map(fold);
  return { chars, folded, words: wordsOf(chars, folded) };
}

/** The words of a query as the matcher reads them: lower-cased, with no accents. */
function queryTerms(query: string): string[] {
  return Array.from(query, fold).join('').split(new RegExp(SEPARATOR, 'g')).filter(Boolean);
}

export type { ReadText, Word };
export { isSeparator, queryTerms, readText };
