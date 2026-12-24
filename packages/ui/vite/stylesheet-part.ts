import { foldAlphas } from './alpha-scan.ts';
import {
  baseCss,
  type FontDisplay,
  fontsCss,
  KNOWN_COLOR_NAMES,
  kromaCss,
  languageCss,
  motionCss,
  pageCss,
  resetCss,
  SOURCE_ROOTS,
  themeCss,
  tokensCss,
  tvCss,
} from './tokens.ts';

const AGGREGATE = 'kroma';

const PARTS = new Map<string, (display: FontDisplay) => string>([
  [AGGREGATE, kromaCss],
  ['tv', tvCss],
  ['tokens', () => tokensCss()],
  ['theme', themeCss],
  ['fonts', fontsCss],
  ['motion', motionCss],
  ['language', languageCss],
  ['reset', resetCss],
  ['page', pageCss],
  ['base', baseCss],
]);

/**
 * The one name either door uses: `import '@kromatv/ui/css'` from an entry that
 * is TypeScript, `@import "@kromatv/ui/css"` from a stylesheet,
 * `@kromatv/ui/css/<part>` for one part of it, and `?url` on the import for a
 * `<link>`.
 *
 * Under `/css`, because a bare `@kromatv/ui` resolves to the TypeScript entry
 * and Tailwind then tries to parse it as a stylesheet.
 */
const SPECIFIER = '@kromatv/ui/css';

const DIRECTIVE = /@import\s+["']@kromatv\/ui\/css(?:\/([a-z]+))?["']\s*;/g;

const specifierOf = (part: string) => (part === AGGREGATE ? SPECIFIER : `${SPECIFIER}/${part}`);

const unknown = (asked: string) =>
  new Error(
    `[kroma-ui] no such stylesheet: ${asked}. Known: ${[...PARTS.keys()].map(specifierOf).join(', ')}`,
  );

/** The stylesheet of one part. An unknown part throws, naming the ones that
 *  exist, where Vite's "failed to resolve import" would not. */
export function partCss(part: string, display: FontDisplay): string {
  const sheet = PARTS.get(part);
  if (!sheet) {
    throw unknown(specifierOf(part));
  }
  return sheet(display);
}

/** The part a package specifier names, or null for any other path. */
export function partNamed(path: string): string | null {
  if (path === SPECIFIER) {
    return AGGREGATE;
  }
  if (!path.startsWith(`${SPECIFIER}/`)) {
    return null;
  }
  const part = path.slice(SPECIFIER.length + 1);
  if (!PARTS.has(part)) {
    throw unknown(path);
  }
  return part;
}

/** `code` with every `@import "@kromatv/ui/css"` directive replaced by the
 *  stylesheet it names, or null when it holds none. */
export function expandDirectives(code: string, display: FontDisplay): string | null {
  const expanded = code.replace(DIRECTIVE, (_, part: string = AGGREGATE) => partCss(part, display));
  return expanded === code ? null : expanded;
}

/** Whether `file` names a step of a colour no stylesheet carries yet. */
export const namesNewStep = (file: string, read: () => string | Promise<string>) =>
  foldAlphas(SOURCE_ROOTS, KNOWN_COLOR_NAMES, file, read);
