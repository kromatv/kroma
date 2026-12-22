import { apiErrorText, useAsyncAction, useT } from '@kromatv/module-sdk';
import { useState } from 'react';
import { useVpnApi } from './api.hook';
import { refusalOf } from './mullvad-refusal';
import type { MullvadConnectBody, MullvadRefusal } from './schemas';

/** Connects to the place in `body`, or frees a slot on the account and connects.
 *  `refusal` is why Mullvad turned the last try down, `error` any other failure. */
export function useMullvadConnect(body: MullvadConnectBody, onConnected: () => void) {
  const t = useT();
  const vpn = useVpnApi();
  const { run, ...progress } = useAsyncAction();
  const [refusal, setRefusal] = useState<MullvadRefusal | null>(null);

  const attempt = async () => {
    setRefusal(null);
    try {
      await vpn.mullvadConnect(body);
      onConnected();
    } catch (error: unknown) {
      const refused = refusalOf(error);
      if (!refused) {
        throw error;
      }
      setRefusal(refused);
    }
  };
  const describe = (cause: unknown) => apiErrorText(cause, t('vpn.mullvadUnavailable'));

  const connect = () => void run(attempt, describe);
  const freeSlot = (deviceId: string) => {
    void run(async () => {
      await vpn.mullvadRemoveDevice(body.accountNumber ?? '', deviceId);
      await attempt();
    }, describe);
  };

  return { ...progress, refusal, connect, freeSlot };
}
