import { apiErrorText } from '@kromatv/client';
import { blockerOf, PUSH_BLOCKER_LABEL } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { useDevicePush } from '#web/features/accounts/account/use-device-push.hook';
import { useAttempt } from '#web/features/accounts/use-attempt.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** The pushes of this device: `toggle` turns them on or off, `sendTest` tries
 * them, and `delivered` is how many devices the last test reached, null until
 * there is one. */
export function usePushSettings() {
  const t = useT();
  const { client } = useWebRuntime();
  const { blocker, subscribed, setSubscribed } = useDevicePush();
  const { busy, error, run } = useAttempt();
  const [delivered, setDelivered] = useState<number | null>(null);

  const toggle = () => {
    setDelivered(null);
    return run(
      () => setSubscribed(!subscribed),
      (reason) => {
        const stopped = blockerOf(reason);
        return t(stopped ? PUSH_BLOCKER_LABEL[stopped] : 'push.failed');
      },
    );
  };
  const sendTest = () => {
    setDelivered(null);
    return run(
      () => client.notifications.push.test().then((sent) => setDelivered(sent.delivered)),
      (reason) => apiErrorText(reason, t('push.testFailed')),
    );
  };

  return { blocker, subscribed, busy, error, delivered, toggle, sendTest };
}
