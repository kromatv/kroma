import { SUPPORTED_LOCALES, translate } from '../i18n/i18n';
import { perVersion } from '../i18n/per-version';

const ABBREVIATIONS = 'vocab.abbreviations';

const abbreviations = perVersion(() => {
  const written = [...SUPPORTED_LOCALES]
    .map((locale) => translate(locale, ABBREVIATIONS))
    .filter((copy) => copy !== ABBREVIATIONS);
  return new Set(
    written.flatMap((copy) => copy.split(',').map((word) => word.trim().toLowerCase())),
  );
});

const isLetter = (char: string): boolean => char.toLowerCase() !== char.toUpperCase();

function lastLetters(text: string): string {
  let from = text.length;
  while (isLetter(text.charAt(from - 1))) {
    from -= 1;
  }
  return text.slice(from);
}

function isAbbreviation(word: string, known: Set<string>): boolean {
  const name = word.endsWith('.') ? lastLetters(word.slice(0, -1)) : '';
  const initial = name.length === 1 && name !== name.toLowerCase();
  return initial || known.has(name.toLowerCase());
}

const STOPPED = /[.!?…؟।。！？]["'”»)\]」』]*$/;
// No space follows a full-width stop.
const FULL_WIDTH_STOP = /[。！？]+["'”»)\]」』]*/g;

const startsLower = ([first = '']: string): boolean => first !== first.toUpperCase();

function sentencesOf(text: string): string[] {
  const known = abbreviations();
  const sentences: string[] = [];
  let open: string[] = [];
  const words = text.replace(FULL_WIDTH_STOP, '$& ').split(/\s+/);
  for (const [at, word] of words.entries()) {
    open.push(word);
    const goesOn = isAbbreviation(word, known) || startsLower(words[at + 1] ?? '');
    if (STOPPED.test(word) && !goesOn) {
      sentences.push(open.join(' '));
      open = [];
    }
  }
  return [...sentences, open.join(' ')].filter(Boolean);
}

const WIDE = /[ᄀ-ᅟ⺀-〾ぁ-㏿㐀-䶿一-鿿가-힣豈-﫿＀-｠]/gu;

function widthOf(text: string): number {
  return text.length + (text.match(WIDE)?.length ?? 0);
}

/**
 * The opening of `synopsis` in whole sentences: as many as fit in `budget`
 * Latin characters, and always the first one, however long it is. Never cut
 * inside a sentence, so it needs no ellipsis and no line clamp. Empty for no
 * synopsis.
 */
export function synopsisLead(synopsis: string | null | undefined, budget: number): string {
  const text = (synopsis ?? '').replace(/\s+/g, ' ').trim();
  if (widthOf(text) <= budget) {
    return text;
  }
  let lead = '';
  for (const sentence of sentencesOf(text)) {
    const joined = `${lead} ${sentence}`.trim();
    if (lead && widthOf(joined) > budget) {
      break;
    }
    lead = joined;
  }
  return lead;
}
