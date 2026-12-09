// Renders the module page mounted at a splat path under / (main shell) or
// /admin (admin shell). The registry resolves the path to an enabled module's
// route; a module that is turned off renders the unavailable state, so its
// pages vanish just like its nav. A path no module claims renders the
// `notFound` the route hands down.

import { type KromaHost, ModuleLoading, ModuleUnavailable } from '@kromatv/module-sdk';
import { type ComponentType, type ReactNode, useMemo } from 'react';
import {
  useModuleHostValue,
  useModuleRouteMatch,
  useModuleT,
} from '#web/modules/module-host-provider.component';
import type { ModuleRouteMatch } from '#web/modules/module-gating';
import { ModulePageFrame } from '#web/modules/module-page-frame.component';

interface ModuleRouteOutletProps {
  path: string;
  notFound: ReactNode;
  /** What the shell puts around a module's page, such as its gutters. */
  frame: ComponentType<{ children: ReactNode }>;
}

export function ModuleRouteOutlet({
  path,
  notFound,
  frame: Frame,
}: Readonly<ModuleRouteOutletProps>) {
  const host = useModuleHostValue();
  const match = useModuleRouteMatch(path);
  // Give the page a host whose i18n resolves the module's OWN catalog first
  // (falling back to the core catalogs). `moduleT` is stable per module + locale.
  const moduleT = useModuleT(match.kind === 'page' ? match.route.moduleId : '');
  const scopedHost = useMemo<KromaHost | null>(
    () =>
      host
        ? {
            ...host,
            i18n: {
              t: moduleT,
              get locale() {
                return host.i18n.locale;
              },
            },
          }
        : null,
    [host, moduleT],
  );

  // The registry is still resolving, so it is too early to say the module is
  // missing: hold the page's silhouette rather than accusing it of absence.
  if (match.kind === 'unknown' && scopedHost) {
    return notFound;
  }
  return <Frame>{pageAt(path, match, scopedHost)}</Frame>;
}

function pageAt(path: string, match: ModuleRouteMatch, host: KromaHost | null): ReactNode {
  if (!host) {
    return <ModuleLoading />;
  }
  if (match.kind !== 'page') {
    return <ModuleUnavailable />;
  }
  const Panel = match.route.component;
  return (
    <ModulePageFrame key={path} moduleId={match.route.moduleId}>
      <Panel host={host} />
    </ModulePageFrame>
  );
}
