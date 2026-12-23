import { BENCH, type Spot } from '#site/lib/house/plan';
import type { Shape } from '#site/lib/house/view';

/** Where something is that stands by the bench. */
export function byTheBench([right, up, near]: Spot, shape: Shape): Spot {
  const [x, y, z] = BENCH[shape];
  return [x + right, y + up, z + near];
}
