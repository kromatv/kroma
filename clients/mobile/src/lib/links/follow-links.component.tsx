import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { pathDestination } from '#mobile/lib/admin-routes';
import { openDestination } from '#mobile/lib/modules/use-follow-path.hook';
import { useSession } from '#mobile/lib/session';
import { type HeldLink, holdLink, useHeldLink } from './held-link';
import { type LinkWay, wayTo } from './way-to';

const NO_MODULE_PAGES: ReadonlySet<string> = new Set();

type Router = ReturnType<typeof useRouter>;

function follow(router: Router, { page }: HeldLink, way: LinkWay): void {
  if (way.kind === 'page') {
    openDestination(router, pathDestination(way.path, page.origin, NO_MODULE_PAGES));
  } else if (way.kind === 'join') {
    const { serverUrl: server, token: invite } = way.invitation;
    router.navigate({ pathname: '/join', params: { server, invite } });
  } else if (way.kind === 'ask') {
    router.navigate({ pathname: '/open', params: { page: page.href } });
  }
}

/** Follows the links the system opens the app for, once the screens around it
 *  are up. `signedInTo` is the server whose pages those screens show, null
 *  before a sign-in. Draws nothing. */
export function FollowLinks({ signedInTo }: Readonly<{ signedInTo: string | null }>): null {
  const router = useRouter();
  const { servers } = useSession();
  const link = useHeldLink();

  useEffect(() => {
    const way = link && wayTo(link, { signedInTo, servers });
    if (link && way && way.kind !== 'wait') {
      holdLink(null);
      follow(router, link, way);
    }
  }, [link, signedInTo, servers, router]);
  return null;
}
