/**
 * Shared style atoms for the settings sub-panels. A row is a <Focusable>, so its
 * ring and lift are the kit's; {@link ROW_FOCUS} is the wash it adds.
 *
 * One live set rather than a constant per name: `styles()` re-resolves against
 * the active theme, so the focus ring and the inks follow a swap. A bag of
 * module constants would keep the palette of module-load time.
 */

import { styles } from '#ui/core';

/** The wash a focused panel row wears under the kit's ring. */
export const ROW_FOCUS = { focus: { bg: 'tint/10' } } as const;

/** The wash a focused value row wears under the kit's ring. */
export const VALUE_ROW_FOCUS = { focus: { bg: 'tint/8' } } as const;

const ROW_BASE = { w: '100%', row: true, align: 'center', radius: 'xl', px: 22, py: 18 } as const;

export const panel = styles({
  panelList: { gap: 10 },

  selectRow: { ...ROW_BASE, gap: 16 },

  menuRow: { ...ROW_BASE, gap: 18 },

  valueRow: { radius: 'xl', px: 22, py: 16 },

  pill: { radius: 'sm', py: 9, bg: 'tint/6' },
});
