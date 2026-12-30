import { usePageWidth } from '#app/shared/layout/page-width.hook';
import type { SlidesSize } from './title-slides.component';

const PICTURED = 960;

/** What the titles to turn to are drawn as beside the controls: pictures where each has the room to be
 *  recognised, bars on a narrower page. */
export function useStopsLook(size: SlidesSize): 'bars' | 'pictures' {
  return usePageWidth() >= PICTURED && size === 'wide' ? 'pictures' : 'bars';
}
