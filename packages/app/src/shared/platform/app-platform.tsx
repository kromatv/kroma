import { createContext, type ReactNode, useContext } from 'react';

/** What only the shell mounting the app knows. `imageUrl` turns a path the
 *  server names an image by into the address to load it from, and gives null
 *  where the shell has no server to reach it on; an address that is already
 *  absolute comes back unchanged. */
export interface AppPlatform {
  imageUrl: (path: string) => string | null;
}

function unmounted(): never {
  throw new Error('An app screen must be rendered within <AppPlatformProvider>');
}

const AppPlatformContext = createContext<AppPlatform>({ imageUrl: unmounted });

/** Hands the shell's platform to every screen under it. A shell mounts one
 *  near its root. */
export function AppPlatformProvider({
  platform,
  children,
}: Readonly<{ platform: AppPlatform; children?: ReactNode }>) {
  return <AppPlatformContext value={platform}>{children}</AppPlatformContext>;
}

/** The shell's platform. Outside an `AppPlatformProvider`, asking it for
 *  anything throws. */
export function useAppPlatform(): AppPlatform {
  return useContext(AppPlatformContext);
}
