import { useRef } from 'react';
import { useConnection } from '#tv/shared/providers/connection';
import { useNav } from '#tv/shared/navigation/router';
import type { AddressProbe } from './use-address-probe.hook';

/** Saves the server that answers at the typed address and goes on to Quick
 * Connect. An address nothing answers at is never saved. */
export function useAddServer(value: string, { resolve }: AddressProbe) {
  const nav = useNav();
  const { addServer } = useConnection();
  const submitting = useRef(false);

  return async () => {
    if (!value.trim() || submitting.current) {
      return;
    }
    submitting.current = true;
    const origin = await resolve();
    submitting.current = false;
    if (origin) {
      addServer(origin.url);
      nav.go('quick');
    }
  };
}
