import type { GroupOrientation } from '#ui/lib/parts/group-shape';

const NOOP = () => {};

function holdCursor(_orientation: GroupOrientation): () => void {
  return NOOP;
}

export { holdCursor };
