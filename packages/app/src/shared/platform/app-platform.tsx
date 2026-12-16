import type { KromaClient } from '@kromatv/client';
import type { LanDiscoveryBridge } from '@kromatv/core';
import { createContext, useContext } from 'react';

/** What only the shell mounting the app knows. `imageUrl` turns a path the
 *  server names an image by into the address to load it from, and gives null
 *  where the shell has no server to reach it on; an address that is already
 *  absolute comes back unchanged.
 *  `client` is the signed-in client, null before anyone has signed in.
 *  `lan` is the device's own DNS-SD browser, on a shell that carries one.
 *  `feedback` answers how a television's sign-in ended with a touch, where the device can. */
export interface AppPlatform {
  imageUrl: (path: string) => string | null;
  client: KromaClient | null;
  lan?: LanDiscoveryBridge;
  feedback?: (result: 'granted' | 'refused') => void;
}

function unmounted(): never {
  throw new Error('An app screen must be rendered within <AppPlatformContext>');
}

/** Hands the shell's platform to every screen under it. A shell renders one
 *  near its root, with its `AppPlatform` as the value. */
export const AppPlatformContext = createContext<AppPlatform>({
  imageUrl: unmounted,
  get client(): never {
    return unmounted();
  },
});

/** The shell's platform. Outside an `AppPlatformContext`, asking it for
 *  anything every shell gives throws. */
export function useAppPlatform(): AppPlatform {
  return useContext(AppPlatformContext);
}
