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
  const { busy: turning, error, run } = useAttempt();
  const [testing, setTesting] = useState(false);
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
  const sendTest = async () => {
    setTesting(true);
    try {
      const sent = await client.notifications.push.test();
      setDelivered(sent.delivered);
    } finally {
      setTesting(false);
    }
  };

  return { blocker, subscribed, busy: turning || testing, error, delivered, toggle, sendTest };
}
