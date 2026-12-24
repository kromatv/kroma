import type { TextDirection } from '@kromatv/i18n';

/** The `textAlign` that puts a string written in `lang` at the start of a line
 *  running `layout`, whichever way its own language is read: a list of
 *  languages keeps one edge. React Native aligns to the layout already. */
export function lineStartOf(_lang: string, _layout: TextDirection): 'start' | 'end' {
  return 'start';
}
