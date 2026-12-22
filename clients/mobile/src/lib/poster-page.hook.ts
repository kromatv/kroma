import { useGutters, usePageWidth } from '#mobile/lib/layout';
import { gridMetrics } from '#mobile/lib/poster-columns';

/** The gutters of a page that lists posters, and how wide its grid draws each
 *  poster. */
export function usePosterPage() {
  const gutters = useGutters();
  const { cardW } = gridMetrics(usePageWidth(), gutters.left + gutters.right);
  return { gutters, cardW };
}
