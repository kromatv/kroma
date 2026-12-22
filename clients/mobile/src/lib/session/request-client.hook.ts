import type { QueryClient } from '@kromatv/client/query';
import { deviceLocale } from '@kromatv/core';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { useMemo, useRef } from 'react';
import { makeClient } from '#mobile/lib/device';
import type { AuthSession } from './auth-session';

/** Builds the client that talks to the server at `url`. */
export type RequestClient = (url: string) => QueryClient;

interface RequestClients extends Pick<AuthSession, 'requestLocale' | 'setRequestLocale'> {
  requestClient: RequestClient;
}

/** Clients that ask each server in the language the app speaks at the time. */
export function useRequestClient(): RequestClients {
  const storage = useDeviceStore();
  const locale = useRef<string>(deviceLocale(storage));
  return useMemo(
    () => ({
      requestClient: (url) => makeClient(url, locale.current),
      requestLocale: () => locale.current,
      setRequestLocale: (next) => {
        locale.current = next;
      },
    }),
    [],
  );
}
