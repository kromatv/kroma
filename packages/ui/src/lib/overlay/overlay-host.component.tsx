// tvOS presents a <Modal> as its own controller, whose remote handler fires only once the system's
// focus enters it, and the focus here is virtual. So dialogs render inside the app, in the stage's
// coordinates; lib/portal leaves the stage for the window.

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useState,
} from 'react';
import { Box } from '#ui/components/atoms/box';
import { style } from '#ui/core';

/** Puts `node` in the host's layer under `id`, or takes it out with `null`. */
type Mount = (id: string, node: ReactNode | null) => void;

const OverlayMount = createContext<Mount | null>(null);

/** Above the player (60) and the toaster (90): a dialog is over everything. */
const LAYER = 95;

export function OverlayHost({ children }: Readonly<{ children: ReactNode }>) {
  const [slots, setSlots] = useState<ReadonlyMap<string, ReactNode>>(EMPTY);

  const mount = useCallback<Mount>((id, node) => {
    setSlots((prev) => {
      // The same element as last time: returning `prev` keeps the host from rendering for ever.
      if (prev.get(id) === node) {
        return prev;
      }
      if (node == null && !prev.has(id)) {
        return prev;
      }
      const next = new Map(prev);
      if (node == null) {
        next.delete(id);
      } else {
        next.set(id, node);
      }
      return next;
    });
  }, []);

  return (
    <OverlayMount value={mount}>
      {children}
      {slots.size > 0 ? (
        // The layer catches nothing itself, so the screen underneath stays pressable.
        <Box fill z={LAYER} style={PASS_THROUGH}>
          {[...slots].map(([id, node]) => (
            <Box key={id} fill style={PASS_THROUGH}>
              {node}
            </Box>
          ))}
        </Box>
      ) : null}
    </OverlayMount>
  );
}

const EMPTY: ReadonlyMap<string, ReactNode> = new Map();

const PASS_THROUGH = style({ pointerEvents: 'box-none' });

/**
 * Is there a host above this? Answerable before the node exists, which is what
 * lets a caller decide what to BUILD from it - a dialog's panel behaves
 * differently in a host than in the <Modal> it otherwise falls back to.
 *
 * `false` is not a failure: an app with no host (the browser client, a phone)
 * has no reason for one, and the caller keeps whatever it did before.
 */
export function useOverlayHost(): boolean {
  return useContext(OverlayMount) != null;
}

/**
 * Render `node` in the nearest <OverlayHost>, and say whether there was one.
 *
 * The node renders in the HOST's position in the React tree, so it reads the
 * context the host sits in rather than the caller's. Everything app-wide (the
 * client, the locale, the theme) is above the host and therefore still there; a
 * context opened by a single screen is not, which is the one thing to know
 * before putting a screen's own provider around a dialog's content.
 */
export function useOverlay(node: ReactNode | null): boolean {
  const mount = useContext(OverlayMount);
  const id = useId();

  useEffect(() => {
    mount?.(id, node);
  }, [mount, id, node]);

  // Apart from the effect above, which runs whenever the node changes: a cleanup there would take
  // the panel out on every render.
  useEffect(() => () => mount?.(id, null), [mount, id]);

  return mount != null;
}
