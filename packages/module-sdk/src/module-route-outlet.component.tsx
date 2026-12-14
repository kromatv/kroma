import { useT } from '@kromatv/ui';
import { type ComponentType, type ReactNode, useMemo } from 'react';
import { ModuleLoading, ModuleUnavailable } from './admin/page-states.component';
import type { KromaHost } from './host';
import type { ModuleRouteMatch } from './module-gating';
import { useModuleHostValue, useModuleRouteMatch } from './module-host';
import { ModulePageFrame } from './module-page-frame.component';

interface ModuleRouteOutletProps {
  path: string;
  notFound: ReactNode;
  frame: ComponentType<{ children: ReactNode }>;
}

function useScopedHost(moduleId: string): KromaHost | null {
  const host = useModuleHostValue();
  const moduleT = useT(moduleId);
  return useMemo<KromaHost | null>(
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
}

/** The page a module registered for `path`, in the shell's `frame`, with a host
 *  whose translator reads the module's own catalog first. A page whose module
 *  is turned off says it is unavailable, and while modules still start the
 *  page's silhouette holds its place. A path no module claims renders
 *  `notFound`, outside the frame. */
export function ModuleRouteOutlet({
  path,
  notFound,
  frame: Frame,
}: Readonly<ModuleRouteOutletProps>) {
  const match = useModuleRouteMatch(path);
  const host = useScopedHost(match.kind === 'page' ? match.route.moduleId : '');
  if (match.kind === 'unknown' && host) {
    return notFound;
  }
  return <Frame>{pageAt(path, match, host)}</Frame>;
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
