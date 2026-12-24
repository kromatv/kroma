import type { SpatialNavigator } from '@kromatv/spatial-nav';

interface FocusQueue {
  /** Focuses the first of `ids` the navigator can reach, now or once it can. */
  request: (...ids: string[]) => void;
  claim: (id: string) => void;
  flush: () => void;
}

/**
 * Focus asked for before the tree it names is whole. A node registers in its
 * mount effect and its parent registers after it, so focus asked for on mount
 * names a node the navigator cannot reach yet. The request is KEPT until it
 * lands: the root retries it on every registration, which is the only moment
 * the tree can have become whole, and after its own renders.
 */
function focusQueue(navigator: SpatialNavigator): FocusQueue {
  let pending: readonly string[] = [];
  let requested = false;
  const focusFirst = (ids: readonly string[]) => ids.some((id) => navigator.focus(id));

  return {
    request(...ids) {
      if (focusFirst(ids)) {
        return;
      }
      pending = ids;
      requested = true;
    },
    claim(id) {
      if (navigator.focusedId || pending.length > 0 || navigator.focus(id)) {
        return;
      }
      pending = [id];
    },
    flush() {
      if (pending.length === 0) {
        return;
      }
      const overtaken = !requested && navigator.focusedId !== null;
      if (overtaken || focusFirst(pending)) {
        pending = [];
        requested = false;
      }
    },
  };
}

export type { FocusQueue };
export { focusQueue };
