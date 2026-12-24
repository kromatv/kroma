/** The <FocusRing> parts mounted inside one <Focusable>. */
export interface RingParts {
  /** Counts one part in, until the function it returns is called. */
  claim: () => () => void;
  taken: () => boolean;
  subscribe: (changed: () => void) => () => void;
}

export function createRingParts(): RingParts {
  const listeners = new Set<() => void>();
  let mounted = 0;
  const count = (by: number) => {
    mounted += by;
    for (const changed of listeners) {
      changed();
    }
  };
  return {
    claim() {
      count(1);
      return () => count(-1);
    },
    taken: () => mounted > 0,
    subscribe(changed) {
      listeners.add(changed);
      return () => {
        listeners.delete(changed);
      };
    },
  };
}
