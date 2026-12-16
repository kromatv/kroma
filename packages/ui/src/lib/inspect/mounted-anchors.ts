import type { ControlEngine } from '../control';
import type { FocusHolder } from '../focus/focus-holder';

/** What the reader needs of a mounted anchor: the instance, which leads to its
 *  tree, and the focus holder and the control engine of the provider that
 *  rendered it. */
export type MountedAnchor = {
  readonly props: Readonly<{ focus: FocusHolder; controls: ControlEngine }>;
};

/** The anchor of every mounted `KitProvider`, the reader's only way into the trees. */
export const mountedAnchors = new Set<MountedAnchor>();
