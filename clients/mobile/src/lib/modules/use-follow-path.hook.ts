import { type ModuleRegistry, moduleContributions } from '@kromatv/module-sdk';
import { useRouter } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useCallback } from 'react';
import { type AdminDestination, pathDestination } from '#mobile/lib/admin-routes';

type Router = ReturnType<typeof useRouter>;

/** Goes to `destination`: pushes the app's screen, or opens the server's web
 *  page in the in-app browser. */
export function openDestination(router: Pick<Router, 'push'>, destination: AdminDestination): void {
  if (destination.kind === 'screen') {
    router.push(destination.href);
  } else {
    void openBrowserAsync(destination.url);
  }
}

/** Follows an address of the web app on the server at `serverUrl`: the app's
 *  screen for it, the page a module of `registry` registered there, or the
 *  server's web page. */
export function useFollowPath(serverUrl: string, registry: ModuleRegistry): (path: string) => void {
  const router = useRouter();
  return useCallback(
    (path: string) => {
      const pages = new Set(moduleContributions(registry).routes.map((route) => route.path));
      openDestination(router, pathDestination(path, serverUrl, pages));
    },
    [router, serverUrl, registry],
  );
}
