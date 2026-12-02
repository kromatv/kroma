import { styles } from '#ui/core';

/** Holds a column in view while the page beside it scrolls the window. A native
 *  screen has no window to scroll, so the column already stays where it is. */
export const viewportPin = styles({ pin: { position: 'sticky', top: 0, maxHeight: '100vh' } });
