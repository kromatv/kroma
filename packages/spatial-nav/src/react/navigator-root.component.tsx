import { type Direction, SpatialNavigator } from '@kromatv/spatial-nav';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useRemoteConfig } from './configure-remote';
import { focusQueue } from './focus-queue';
import { HostContext, type NavigatorHost, ParentIdContext } from './navigator-context';
import { LockContext } from './use-lock-navigator.hook';

const ROOT_ID = 'root';

interface NavigatorRootProps {
  children: ReactNode;
  /** Whether this navigator answers the remote. False parks the scope: its
   *  nodes stay registered, in the order they registered, while the presses go
   *  to whichever navigator is still listening. */
  active?: boolean;
  /** A direction the navigator handled with nothing to move to. */
  onEdge?: (direction: Direction) => void;
}

/**
 * One navigator, for one screen. Several can be mounted at once; a press
 * reaches all of them and only the unlocked ones answer, which is how a dialog
 * takes the remote from the screen it opened over.
 */
function NavigatorRoot({ children, active = true, onEdge }: Readonly<NavigatorRootProps>) {
  const remote = useRemoteConfig();
  const [navigator] = useState(() => new SpatialNavigator());
  const [queue] = useState(() => focusQueue(navigator));

  const host = useMemo<NavigatorHost>(
    () => ({ navigator, requestFocus: queue.request, claimFocus: queue.claim }),
    [navigator, queue],
  );
  const lock = useMemo(
    () => ({ lock: () => navigator.lock(), unlock: () => navigator.unlock() }),
    [navigator],
  );

  const edge = useRef(onEdge);
  useEffect(() => {
    edge.current = onEdge;
  });

  useEffect(() => {
    navigator.registerNode(ROOT_ID, { orientation: 'vertical' });
    return () => navigator.unregisterNode(ROOT_ID);
  }, [navigator]);

  useEffect(() => navigator.routeEdge((direction) => edge.current?.(direction)), [navigator]);

  useEffect(
    () => remote?.subscribe((direction) => navigator.handle(direction)),
    [navigator, remote],
  );

  useEffect(() => {
    if (active) {
      return undefined;
    }
    navigator.lock();
    return () => navigator.unlock();
  }, [active, navigator]);

  // A tile may ask before its parent has registered, with no render to come back for it, so the
  // queue is read again on each registration.
  useEffect(() => navigator.watchRegistrations(queue.flush), [navigator, queue]);

  useEffect(queue.flush);

  return (
    <HostContext.Provider value={host}>
      <LockContext.Provider value={lock}>
        <ParentIdContext.Provider value={ROOT_ID}>{children}</ParentIdContext.Provider>
      </LockContext.Provider>
    </HostContext.Provider>
  );
}

export type { NavigatorRootProps };
export { NavigatorRoot };
