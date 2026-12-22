const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const MULTIPLIER = 48_271;
const MODULUS = 2 ** 31 - 1;

/** `length` letters that look like sealed data, the same ones for the same `seed`. */
export function sealedText(seed: number, length: number): string {
  let state = seed;
  return Array.from({ length }, () => {
    state = (state * MULTIPLIER) % MODULUS;
    return LETTERS[state % LETTERS.length];
  }).join('');
}
