import type { I18nOptions } from './instance';

const METACHARACTER = /[.*+?^${}()|[\]\\]/g;

const quoted = (delimiter: string) => delimiter.replace(METACHARACTER, String.raw`\$&`);

const FORMAT = /,.*/;

const nameOf = (placeholder: string) => placeholder.replace(FORMAT, '').trim();

/** Finds the placeholders left in a rendered text, by the delimiters the
 *  instance interpolates with. */
export function holeScanner({
  prefix = '{{',
  suffix = '}}',
}: NonNullable<I18nOptions['interpolation']> = {}): (text: string) => string[] {
  const pattern = new RegExp(`${quoted(prefix)}.+?${quoted(suffix)}`, 'g');
  return (text) =>
    [...text.matchAll(pattern)].map(([hole]) => nameOf(hole.slice(prefix.length, -suffix.length)));
}
