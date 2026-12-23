import type { ReactNode } from 'react';
import { useInsideFocusScope } from '../focus/focus-presence';
import { useLockFocusBehind } from '../focus/focus-scope.component';
import type { FocusHold } from './held-focus.component';
import { Modal } from './modal.component';
import { useModalPortalRepair } from './modal-portal.hook';
import { useOverlay, useOverlayHost } from './overlay-host.component';
import { ScopeCarrier } from './scope-carrier.component';
import { useScrollLock } from './scroll-lock';

interface ModalSurface {
  open: boolean;
  /** Still drawn, for a surface that plays an exit. Defaults to `open`. */
  mounted?: boolean;
  onClose?: () => void;
  animationType: 'fade' | 'none';
}

/** Stands what `draw` returns over the whole app, holds the page's scroll, and
 *  locks the navigator the caller sits in. It renders in the overlay host where
 *  there is one: a `<Modal>` on a television never receives a press. */
export function useModalSurface(
  { open, mounted = open, onClose, animationType }: Readonly<ModalSurface>,
  draw: (hold: FocusHold) => ReactNode,
): ReactNode {
  useModalPortalRepair(mounted);
  useScrollLock(mounted);
  useLockFocusBehind(open);
  const trapped = useInsideFocusScope();
  const hosted = useOverlayHost();
  const surface = mounted ? draw({ trapped, bridge: !hosted }) : null;
  useOverlay(surface);
  if (!mounted || hosted) {
    return null;
  }
  return (
    <Modal transparent visible animationType={animationType} onRequestClose={onClose}>
      <ScopeCarrier>{surface}</ScopeCarrier>
    </Modal>
  );
}
