// Text metrics shared by the browse screens (person, genre picker, genre
// grid, library grid): the 10-foot sizes the design specifies for a screen's
// hero title and its empty state.

import { typeSpec as textRoles, fontSizes as textSizes, tracking } from '@kromatv/ui/kit';
import type { TextStyle } from 'react-native';

// `clamp(34px, 5.5vh, 60px)` resolves to 59px on the fixed 1080-tall stage,
// so it is spelled as the resolved value.
export const TITLE: TextStyle = {
  fontSize: textRoles.bannerTv.size,
  lineHeight: 58,
  fontWeight: '700',
  letterSpacing: 59 * tracking.display,
};

/** Where a browse screen sets its first line: under the top bar, whose pill
 *  ends 108 px down. */
export const UNDER_TOP_NAV = 112;

export const EMPTY: TextStyle = {
  fontSize: textSizes.largeLabel,
  fontWeight: '500',
  textAlign: 'center',
  maxWidth: 640,
};
