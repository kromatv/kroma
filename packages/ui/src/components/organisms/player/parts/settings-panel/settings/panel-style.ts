/**
 * Shared style atoms for the settings sub-panels. A row is a <Focusable>, so its
 * ring and lift are the kit's; its `':focus'` is the wash it adds.
 *
 * One live set rather than a constant per name: `styles()` re-resolves against
 * the active theme, so the focus ring and the inks follow a swap. A bag of
 * module constants would keep the palette of module-load time.
 */

import { styles } from '#ui/core';

/** How far inside its row a label starts. The rows reach out of the title's column by
 * as much, so the two begin on one line. */
export const ROW_INSET = 22;

const ROW_BASE = {
  w: '100%',
  row: true,
  align: 'center',
  radius: 'xl',
  px: ROW_INSET,
  py: 18,
  ':focus': { bg: 'tint/10' },
} as const;

export const panel = styles({
  panelList: { gap: 10 },

  loose: { px: ROW_INSET },

  selectRow: { ...ROW_BASE, gap: 16 },

  menuRow: { ...ROW_BASE, gap: 18 },

  valueRow: { radius: 'xl', px: ROW_INSET, py: 16, ':focus': { bg: 'tint/8' } },

  pill: { radius: 'sm', py: 9, bg: 'tint/6' },
});
