import { WEB } from '#ui/lib/platform';

/** What a scroller the remote drives wears: a television has no wheel, and a
 *  view that scrolls itself is one more thing for the platform to focus. */
export const QUIET_SCROLLER = {
  showsVerticalScrollIndicator: false,
  showsHorizontalScrollIndicator: false,
  scrollEventThrottle: 16,
  scrollEnabled: WEB,
};
