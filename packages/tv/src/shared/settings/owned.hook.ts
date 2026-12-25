import type { SessionStorage } from '@kromatv/client';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { type Context, useContext, useState } from 'react';

/** What the app root provides, or a value of the caller's own over the device
 * store where a screen is mounted without that root. */
export function useOwned<T>(
  context: Context<T | null>,
  create: (storage: SessionStorage | null) => T,
): T {
  const storage = useDeviceStore();
  const provided = useContext(context);
  const [owned] = useState(() => (provided ? null : create(storage)));
  const value = provided ?? owned;
  if (!value) {
    throw new Error('A preference lost its owning root');
  }
  return value;
}
