import type { RowFade } from './row-fade';

/** Nothing: a browser masks the row itself. */
export function RowCover(_fade: Readonly<RowFade>) {
  return null;
}
