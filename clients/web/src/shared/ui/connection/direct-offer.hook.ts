import { useState } from 'react';
import { useDirectRoute } from '#web/shared/lib/connection/direct-connection';
import { dismissOffer, offerDismissed, shouldOffer } from '#web/shared/lib/connection/direct-offer';
import { useKromaClient } from '#web/shared/lib/providers/web-runtime';

type Attempt = 'idle' | 'trying' | 'failed';

/** Whether to offer the direct route, how the last try at it went, and the two
 *  answers to the offer. */
export function useDirectOffer() {
  const { baseUrl } = useKromaClient();
  const direct = useDirectRoute();
  const [dismissed, setDismissed] = useState(() => offerDismissed(baseUrl));
  const [attempt, setAttempt] = useState<Attempt>('idle');

  const connect = async () => {
    setAttempt('trying');
    const outcome = await direct.connectNow();
    setAttempt(outcome.kind === 'direct' ? 'idle' : 'failed');
  };
  const dismiss = () => {
    dismissOffer(baseUrl);
    setDismissed(true);
  };

  return { offered: shouldOffer(direct, dismissed), attempt, connect, dismiss };
}
