// Two engines cannot both own the ring: while tvOS's search field and keyboard are on screen, the
// chrome says which one does.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

/** Which engine holds the ring: the television's own, or the navigator. */
type FocusOwner = 'platform' | 'app';

/** A direction the navigator handled with nowhere to move. */
type FocusDirection = 'up' | 'down' | 'left' | 'right';

type EdgeHandler = (direction: FocusDirection) => void;

interface PlatformFocusHost {
  claim: (owner: FocusOwner | null) => void;
  listen: (handler: EdgeHandler | null) => void;
}

const PlatformFocus = createContext<PlatformFocusHost | null>(null);

/** Wrap a screen's children in this via <FocusScope>; never directly. */
const PlatformFocusProvider = PlatformFocus.Provider;

const PlatformOwner = createContext<FocusOwner | null>(null);

/** Set by <FocusScope>: who holds the television's focus while a platform chrome is up. */
const PlatformOwnerProvider = PlatformOwner.Provider;

/** Whether the television's own focus engine holds the focus, so the
 * navigator's ring must not draw: two rings on screen read as two focuses. */
function usePlatformHoldsFocus(): boolean {
  return useContext(PlatformOwner) === 'platform';
}

/** Whether a platform chrome is up. The television's focus then stays on the chrome's own views,
 *  even while the navigator holds the ring, so a control must not ask for it. */
function useUnderPlatformChrome(): boolean {
  return useContext(PlatformOwner) !== null;
}

/**
 * Declared by a platform chrome drawn inside a scope. `owner` is who holds the
 * television's focus right now, null while no chrome is up. `onEdge` hears the
 * directions the navigator could not act on, which is how a chrome takes the
 * focus back when the ring is already against its side of the screen.
 */
function usePlatformFocus(owner: FocusOwner | null, onEdge?: EdgeHandler): void {
  const host = useContext(PlatformFocus);
  useEffect(() => {
    host?.claim(owner);
    return () => host?.claim(null);
  }, [host, owner]);
  useEffect(() => {
    host?.listen(onEdge ?? null);
    return () => host?.listen(null);
  }, [host, onEdge]);
}

interface PlatformFocusState {
  owner: FocusOwner | null;
  onEdge: (direction: string) => void;
  host: PlatformFocusHost;
}

/** The <FocusScope> half: what the scope renders around, and the value it
 * provides to whatever chrome is drawn inside it. */
function usePlatformFocusHost(): PlatformFocusState {
  const [owner, setOwner] = useState<FocusOwner | null>(null);
  // A ref: a chrome's handler is often an inline closure, and state would rebuild the navigator
  // for each one.
  const edge = useRef<EdgeHandler | null>(null);
  const host = useMemo<PlatformFocusHost>(
    () => ({
      claim: setOwner,
      listen: (handler) => {
        edge.current = handler;
      },
    }),
    [],
  );
  const onEdge = useCallback((direction: string) => {
    const arrow = ARROWS[direction];
    if (arrow) {
      edge.current?.(arrow);
    }
  }, []);
  return { owner, onEdge, host };
}

const ARROWS: Record<string, FocusDirection | undefined> = {
  up: 'up',
  down: 'down',
  left: 'left',
  right: 'right',
};

export type { FocusDirection, FocusOwner };
export {
  PlatformFocusProvider,
  PlatformOwnerProvider,
  usePlatformFocus,
  usePlatformFocusHost,
  usePlatformHoldsFocus,
  useUnderPlatformChrome,
};
