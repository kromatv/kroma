import { BRANDS, RUDE, RUDE_WORDS, TRUSTED, WHOLE } from './kept-words';

/** Why nobody may have a name: it is no name, or one of those that are kept back. */
export type NameFault = 'name-invalid' | 'name-refused';

const SHAPE = /^(?!.*--)[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/;
/** A name of a server's own is made of these, twenty of them: one like it could be taken for
 *  the server of somebody else. */
const OWN = /^[a-z2-7]{20}$/;
const LOOKS = '0134578l';
const LIKE = 'oieastbi';

const folded = (text: string) =>
  text.replaceAll(/[0134578l]/g, (sign) => LIKE.charAt(LOOKS.indexOf(sign)));
const foldedAll = (words: readonly string[]) => words.map(folded);

const KEPT_WHOLE = new Set(WHOLE);
const KEPT_WORDS = new Set(foldedAll([...TRUSTED, ...RUDE_WORDS]));
const KEPT_ANYWHERE = foldedAll([...BRANDS, ...RUDE]);

function isKept(name: string): boolean {
  const seen = folded(name);
  const joined = seen.replaceAll('-', '');
  return (
    KEPT_WHOLE.has(name) ||
    [joined, ...seen.split('-')].some((word) => KEPT_WORDS.has(word)) ||
    KEPT_ANYWHERE.some((word) => joined.includes(word))
  );
}

/** What is wrong with `name` as the first label of a server's host, or null when it may be
 *  taken. Digits that stand for letters count as those letters. */
export function faultOf(name: string): NameFault | null {
  if (!SHAPE.test(name) || OWN.test(name)) {
    return 'name-invalid';
  }
  return isKept(name) ? 'name-refused' : null;
}
