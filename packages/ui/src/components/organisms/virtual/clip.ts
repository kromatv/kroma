import { styles } from '#ui/core';

// The room a focused tile's growth, ring and shadow need past the list.
export const FOCUS_BLEED = 32;

// Enough that a fast press does not outrun the window.
export const OVERSCAN = 2;

// Clips the translated content, with a negative inset and the same padding: the content area is
// the list, the clip reaches past it.
export const clipStyles = styles({
  clip: {
    absolute: true,
    top: -FOCUS_BLEED,
    end: -FOCUS_BLEED,
    bottom: -FOCUS_BLEED,
    start: -FOCUS_BLEED,
    p: FOCUS_BLEED,
    overflow: 'hidden',
    pointerEvents: 'box-none',
  },

  // Flush at the top, where the bleed would show a scrolled-off row through the filter strip
  // above.
  column: {
    absolute: true,
    top: 0,
    end: -FOCUS_BLEED,
    bottom: -FOCUS_BLEED,
    start: -FOCUS_BLEED,
    pe: FOCUS_BLEED,
    pb: FOCUS_BLEED,
    ps: FOCUS_BLEED,
    overflow: 'hidden',
  },

  scroller: { my: -FOCUS_BLEED, py: FOCUS_BLEED, pointerEvents: 'none' },
  through: { pointerEvents: 'auto' },
});
