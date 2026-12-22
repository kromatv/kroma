import type { ReactNode } from 'react';
import { useInsideFocusScope } from '#ui/lib/focus/focus-presence';
import { Modal } from '#ui/lib/overlay/modal.component';
import { ScopeCarrier } from '#ui/lib/overlay/scope-carrier.component';

/** What `<PopupLayer>` takes. */
export interface PopupLayerProps {
  /** Closes the popup, for the system's own Back. Absent, the popup leaves
   *  every press to the page. */
  onClose?: () => void;
  children: ReactNode;
}

/** The layer an anchored popup is placed in, over the whole window. A popup
 *  that a press outside closes takes a native modal, the one layer above every
 *  screen; one that leaves the presses to the page, or a television, whose
 *  virtual focus a modal never hears, draws in place. */
export function PopupLayer({ onClose, children }: Readonly<PopupLayerProps>) {
  const remote = useInsideFocusScope();
  if (!onClose || remote) {
    return <>{children}</>;
  }
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <ScopeCarrier>{children}</ScopeCarrier>
    </Modal>
  );
}
