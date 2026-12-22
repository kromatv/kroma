import { useState } from 'react';
import { useAcquisitionApi } from './api.hook';
import { grabBody } from './manual-release';
import type { ManualReleaseView } from './schemas';
import { useAttempt } from './use-attempt.hook';

/** Grabs a release a free search found. `grabbed` is the title of the last one
 *  that went through, until the next is tried. */
export function useManualGrab() {
  const acquisition = useAcquisitionApi();
  const { busy, error, attempt } = useAttempt();
  const [grabbed, setGrabbed] = useState<string | null>(null);
  const grab = (release: ManualReleaseView) => {
    setGrabbed(null);
    void attempt(async () => {
      await acquisition.add(grabBody(release));
      setGrabbed(release.title);
    });
  };
  return { busy, error, grabbed, grab };
}
