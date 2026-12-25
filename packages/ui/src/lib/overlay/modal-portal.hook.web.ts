// react-native-web 0.21 appends the modal's container during render and removes it in a cleanup,
// so StrictMode leaves the modal in a detached node. One more render builds it again.

import { useEffect, useReducer } from 'react';

/**
 * Call from the component that renders the `<Modal>` - the repair is a re-render
 * of the Modal's PARENT, since that is what re-runs ModalPortal's render. Repairs
 * when `mounted` turns true, so a dialog that opens later is fixed on open, not
 * only on first mount.
 */
function useModalPortalRepair(mounted: boolean): void {
  const [, repair] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (mounted) {
      repair();
    }
  }, [mounted]);
}

export { useModalPortalRepair };
