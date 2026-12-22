import { apiErrorText } from '@kromatv/client';
import { useAsyncAction, useT } from '@kromatv/module-sdk';
import { useState } from 'react';
import { useAcquisitionApi } from './api.hook';
import { grabBody } from './manual-release';
import type { ManualReleaseView } from './schemas';

/** Grabs a release a free search found. `grabbed` is the title of the last one
 *  that went through, until the next is tried. */
export function useManualGrab() {
  const t = useT();
  const acquisition = useAcquisitionApi();
  const { busy, error, run } = useAsyncAction();
  const [grabbed, setGrabbed] = useState<string | null>(null);
  const grab = (release: ManualReleaseView) => {
    setGrabbed(null);
    void run(
      async () => {
        await acquisition.add(grabBody(release));
        setGrabbed(release.title);
      },
      (e) => apiErrorText(e, t('requests.actionFailed')),
    );
  };
  return { busy, error, grabbed, grab };
}
