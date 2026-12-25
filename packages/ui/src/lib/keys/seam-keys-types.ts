import type { GroupOrientation } from '#ui/lib/parts/group-shape';

interface ResizableKeysOptions {
  /** While true the seam owns the four directions, and nothing else moves. */
  held: boolean;
  orientation: GroupOrientation;
  /** `-1` towards the start of the group (left, up), `1` towards its end. */
  onNudge: (towards: -1 | 1) => void;
  /** Select, Escape or Back: the reader is done. */
  onRelease: () => void;
}

export type { ResizableKeysOptions };
