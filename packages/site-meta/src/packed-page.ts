const LETTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const PACKED = /^[\dA-Za-z]{1,2000}$/;
const BASE = BigInt(LETTERS.length);

const ID = '<id>';
const ID_COUNT = 1n << 64n;
const COMMON = ['/movies/', '/shows/', 'kroma.', '.com'];
const WORDS =
  '/join?invite= /together/ ?key= http:// .kroma.direct .duckdns.org .synology.me .net .org .ch .fr .de'.split(
    ' ',
  );
const PIECE = new RegExp(
  String.raw`[\da-f]{16}|${[...COMMON, ...WORDS].map(literal).join('|')}|[^]`,
  'g',
);

const MARK = 101n;
const END = 128n;
const SHARES = sharesOf([
  [128n, [ID, ...COMMON, '.']],
  [64n, Array.from('acdeilmnorst')],
  [32n, [...WORDS, ...Array.from('bfghjkpquvwxyz0123456789-')]],
  [8n, Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ/_=?&%:')],
  [1n, Array.from('!"#$\'()*+,;<>@[\\]^`{|}~')],
]);
const SHARE_OF = new Map(SHARES.map((share) => [share.piece, share]));
const TOTAL = SHARES.reduce((sum, { width }) => sum + width, END);

interface Share {
  piece: string;
  from: bigint;
  width: bigint;
}

function literal(word: string): string {
  return word.replace(/[.?]/g, String.raw`\$&`);
}

function sharesOf(tiers: readonly (readonly [bigint, readonly string[]])[]): readonly Share[] {
  let from = END;
  return tiers.flatMap(([width, pieces]) =>
    pieces.map((piece) => {
      const share = { piece, from, width };
      from += width;
      return share;
    }),
  );
}

function lettersOf(state: bigint): string {
  let letters = '';
  for (let left = state; left > 0n; left /= BASE) {
    letters = LETTERS.charAt(Number(left % BASE)) + letters;
  }
  return letters;
}

function stateOf(letters: string): bigint {
  return Array.from(letters).reduce(
    (state, letter) => state * BASE + BigInt(LETTERS.indexOf(letter)),
    0n,
  );
}

/**
 * `page` in as few letters and digits as its spelling allows, or `null` when it
 * is too long or holds a character no address has. What a KROMA address is
 * often made of takes the least room. Anyone can read it back with `unpacked`:
 * it hides nothing from whoever has it.
 */
export function packed(page: string): string | null {
  let state = MARK;
  for (const [piece] of [...page.matchAll(PIECE)].reverse()) {
    const id = piece.length === 16 && !SHARE_OF.has(piece);
    const share = SHARE_OF.get(id ? ID : piece);
    if (!share) {
      return null;
    }
    const held = id ? state * ID_COUNT + BigInt(`0x${piece}`) : state;
    state = (held / share.width) * TOTAL + (held % share.width) + share.from;
  }
  const letters = lettersOf(state);
  return PACKED.test(letters) ? letters : null;
}

/**
 * The page `packed` made `letters` from, or `null` when it did not make them:
 * a link that was cut or mistyped, or that somebody made up. Links already sent
 * are read with the same table, so another table needs another mark in the link.
 */
export function unpacked(letters: string): string | null {
  let state = PACKED.test(letters) ? stateOf(letters) : 0n;
  let page = '';
  while (state >= END) {
    const place = state % TOTAL;
    const share = SHARES.find(({ from, width }) => place >= from && place < from + width);
    if (!share) {
      return null;
    }
    state = (state / TOTAL) * share.width + place - share.from;
    if (share.piece === ID) {
      page += (state % ID_COUNT).toString(16).padStart(16, '0');
      state /= ID_COUNT;
    } else {
      page += share.piece;
    }
  }
  return state === MARK ? page : null;
}
