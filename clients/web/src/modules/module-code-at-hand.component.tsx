import { useModuleHostState, useVisibleModuleNav } from '@kromatv/module-sdk';
import { useEffect, useEffectEvent } from 'react';
import { fetchPageCode } from '#web/modules/page-code';
import { useAuth } from '#web/shared/lib/providers/auth';

const SETTLED_MS = 3000;

/** Fetches the code of the module pages the menu links to, once the page the app
 *  opened on has settled, so that the first one opened waits for none of it.
 *  `ready` puts what those pages import in their reach. */
export function ModuleCodeAtHand({ ready }: Readonly<{ ready: () => Promise<void> | null }>) {
  const { host, routes } = useModuleHostState();
  const links = useVisibleModuleNav(useAuth().user);

  const fetchCode = useEffectEvent(async () => {
    const pages = links.flatMap(({ moduleId, to }) =>
      routes.filter((page) => page.moduleId === moduleId && to.endsWith(`/${page.path}`)),
    );
    if (pages.length > 0) {
      await ready();
    }
    await Promise.all(pages.map(({ component }) => fetchPageCode(component)));
  });

  useEffect(() => {
    if (!host) {
      return undefined;
    }
    const timer = setTimeout(() => void fetchCode(), SETTLED_MS);
    return () => clearTimeout(timer);
  }, [host]);
  return null;
}
