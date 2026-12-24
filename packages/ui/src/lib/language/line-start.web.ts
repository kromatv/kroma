import { directionOf, type TextDirection } from '@kromatv/i18n';

/** The `textAlign` that puts a string written in `lang` at the start of a line
 *  running `layout`, whichever way its own language is read: a list of
 *  languages keeps one edge. A browser aligns to the string's own direction. */
export function lineStartOf(lang: string, layout: TextDirection): 'start' | 'end' {
  return directionOf(lang) === layout ? 'start' : 'end';
}
