/** A live set, not constants: `styles()` resolves against the active theme. */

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

  part: { mt: 14, mb: 8 },

  selectRow: { ...ROW_BASE, gap: 16 },

  menuRow: { ...ROW_BASE, gap: 18 },

  valueRow: { radius: 'xl', px: ROW_INSET, py: 16, ':focus': { bg: 'tint/8' } },

  pill: { radius: 'sm', py: 9, bg: 'tint/6' },
});
