import type { AnyRouter } from '@tanstack/react-router';
import { preload } from 'react-dom';
import { splashPicture } from '#web/shared/lib/accounts/splash-picture';
import { isAuthed } from '#web/shared/lib/connection/api';
import { nextTask } from '#web/shared/lib/device/next-task';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';

const BEHIND_SIGN_IN = new Set(['/_app', '/admin']);

/** Moves a visitor with no account open on this device to the sign-in page
 * before the router loads the page they asked for, which they come back to. */
export function openAtSignIn(router: AnyRouter): void {
  const { href, pathname } = router.latestLocation;
  const [asked] = router.getMatchedRoutes(pathname);
  if (!isAuthed() && asked.some(({ id }) => BEHIND_SIGN_IN.has(id))) {
    const signIn = router.buildLocation({ to: '/login', search: { redirect: href } });
    router.history.replace(signIn.href);
  }
}

/** Asks for the code, the settings and the picture of the sign-in page while
 * the app is still starting, when that is where it opens. */
export async function prepareSignIn(router: AnyRouter): Promise<void> {
  if (router.history.location.pathname !== '/login') {
    return;
  }
  const { runtime }: { runtime: WebRuntime } = router.options.context;
  const { queryClient, queries } = runtime;
  const { signIn, splash } = queries.serverQueries;
  void router.loadRouteChunk(router.routesByPath['/login'])?.catch(() => undefined);
  await nextTask();
  void queryClient.query(signIn()).catch(() => undefined);
  void queryClient.query(splash()).then(
    ([first]) => first && preload(splashPicture(first), { as: 'image' }),
    () => undefined,
  );
}
