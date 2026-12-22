import { type AccountStorage, createAccountStorage } from '@kromatv/client/accounts';
import { useMemo } from 'react';
import { useDeviceStore } from '#ui/lib/device/device-store';

/** Session persistence follows the same root backend as UI preferences. */
export function useAccountStorage(): AccountStorage {
  const storage = useDeviceStore();
  return useMemo(() => createAccountStorage(storage), [storage]);
}
