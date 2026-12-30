import type { KromaClient } from '@kromatv/client';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { useEffect } from 'react';
import { useServerReachable } from '../offline/offline';
import { onCrash, sendCrashes } from './crash-log';

/** Sends `client` what went wrong in the app, at once or as soon as its server answers. */
export function useCrashReports(client: KromaClient | null): void {
  const store = useDeviceStore();
  const reachable = useServerReachable();
  useEffect(() => {
    if (!client || !store || !reachable) {
      return undefined;
    }
    let sent = Promise.resolve();
    const send = () => {
      sent = sent.then(() => sendCrashes(client, store));
    };
    send();
    return onCrash(send);
  }, [client, store, reachable]);
}
