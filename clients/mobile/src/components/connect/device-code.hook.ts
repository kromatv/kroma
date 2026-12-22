import type { KromaClient } from '@kromatv/client';
import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import { useClient } from '#mobile/lib/session';

/** How many digits a television shows. */
export const CODE_LENGTH = 4;

interface Entry {
  code: string;
  state: 'idle' | 'busy' | 'error';
}

async function connectDevice(client: KromaClient, code: string): Promise<boolean> {
  try {
    await client.accounts.quickConnect.authorize(code);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    return true;
  } catch {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    return false;
  }
}

/** The code being entered, sent at its last digit. `enter` takes the whole code
 *  so far, `scan` one read by the camera, once until it is refused. */
export function useDeviceCode(onConnected: () => void) {
  const client = useClient();
  const [entry, setEntry] = useState<Entry>({ code: '', state: 'idle' });
  const scanned = useRef(false);

  const submit = async (code: string) => {
    setEntry({ code, state: 'busy' });
    if (await connectDevice(client, code)) {
      onConnected();
      return;
    }
    setEntry({ code: '', state: 'error' });
    scanned.current = false;
  };

  const enter = (next: string) => {
    const code = next.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setEntry({ code, state: 'idle' });
    if (code.length === CODE_LENGTH) {
      void submit(code);
    }
  };

  const scan = (found: string) => {
    if (!scanned.current && entry.state !== 'busy') {
      scanned.current = true;
      enter(found);
    }
  };

  return { ...entry, enter, scan };
}
