import { readFileSync } from 'node:fs';

const PALETTE = new URL('../../../ui/src/core/tokens/colors.ts', import.meta.url);
const TOKEN_WORD = /^([A-Za-z][A-Za-z0-9]*)(\/\d+(?:\.\d+)?)?$/;
const CSS_KEYWORDS = new Set(['text']);
const palette = { names: null };

/** Reads the kit's colour token names from the palette's source of truth. */
export function paletteNames(source = readFileSync(PALETTE, 'utf8')) {
  const block = /export const colors = \{([\s\S]*?)\n\} as const;/.exec(source)?.[1] ?? '';
  const names = [...block.matchAll(/^ {2}([A-Za-z][A-Za-z0-9]*):/gm)].map((match) => match[1]);
  if (!names.length) {
    throw new Error(`no-unresolved-color-tokens: no colour token found in ${PALETTE.pathname}`);
  }
  return new Set(names);
}

function kitNames() {
  palette.names ??= paletteNames();
  return palette.names;
}

function splitWords(text) {
  return text
    .replaceAll(/url\([^)]*\)/g, ' ')
    .split(/[\s,()]+/)
    .filter(Boolean);
}

function quasiWords(quasi, index, last) {
  const text = quasi.value.cooked ?? '';
  const openStart = index > 0 && !/^[\s,()]/.test(text);
  const openEnd = index < last && !/[\s,()]$/.test(text);
  return splitWords(text).slice(openStart ? 1 : 0, openEnd ? -1 : undefined);
}

function wordsOf(node) {
  if (node.type === 'Literal') {
    return typeof node.value === 'string' ? splitWords(node.value) : [];
  }
  if (node.type !== 'TemplateLiteral') {
    return [];
  }
  const last = node.quasis.length - 1;
  return node.quasis.flatMap((quasi, index) => quasiWords(quasi, index, last));
}

function isWhole(node, words) {
  return words.length === 1 && !(node.type === 'TemplateLiteral' && node.expressions.length);
}

function tokenOf(word, whole) {
  const match = TOKEN_WORD.exec(word);
  if (!match || !kitNames().has(match[1])) {
    return undefined;
  }
  return whole || match[2] || !CSS_KEYWORDS.has(match[1]) ? word : undefined;
}

/** The kit colour tokens a string or a template names. */
export function tokensIn(node) {
  const words = wordsOf(node);
  const whole = isWhole(node, words);
  return words.map((word) => tokenOf(word, whole)).filter(Boolean);
}
