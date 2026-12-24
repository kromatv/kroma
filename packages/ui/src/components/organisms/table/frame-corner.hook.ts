import type { Radius } from '#ui/core/tokens/layout';
import { useRingScope } from '#ui/lib/focus-ring/ring-scope';
import type { TableVariant } from './table-context';

/** The corner a row stands in: the frame's, less the inset the rows keep from
 *  it. A plain table has no frame, so none. */
export function useFrameCorner(variant: TableVariant): Radius {
  const corner = useRingScope()?.corner ?? 0;
  return variant === 'framed' ? corner : 0;
}
