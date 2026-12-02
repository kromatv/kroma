import { styles } from '#ui/core';

/** Padding that clears a phone's notch at the top of an edge-to-edge surface and
 *  its home indicator at the bottom, where a browser reports them. */
export const safeArea = styles({
  top: { paddingTop: 'env(safe-area-inset-top, 0px)' },
  bottom: { paddingBottom: 'env(safe-area-inset-bottom, 0px)' },
});
