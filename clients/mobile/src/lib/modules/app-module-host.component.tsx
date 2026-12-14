import { ModuleHostStateProvider } from '@kromatv/module-sdk';
import { useLocale, useT } from '@kromatv/ui';
import { type ReactNode, useState } from 'react';
import { useClient, useSession } from '#mobile/lib/session';
import { ModuleFailures } from './module-failures';
import { useNativeModuleHost } from './native-module-host.hook';
import { createNativeModules } from './native-modules';
import { nativeSourceOf } from './native-source';
import { PathFollower } from './router-stand-in';
import { useFollowPath } from './use-follow-path.hook';

/** Runs the server's module frontends in the app for everything below it:
 *  their pages, panels and nav, the reason each one that failed to load
 *  failed, and the web router's stand-ins over the app's navigation. Mounted
 *  where module pages are drawn, so an app that never shows one loads none. */
export function AppModuleHost({ children }: Readonly<{ children: ReactNode }>) {
  const client = useClient();
  const { user } = useSession();
  const [runtime] = useState(() => createNativeModules(nativeSourceOf(client)));
  const follow = useFollowPath(client.baseUrl, runtime.registry);
  const t = useT('');
  const locale = useLocale();
  const { state, failures } = useNativeModuleHost(runtime, {
    client,
    user,
    t,
    locale,
    navigate: follow,
  });
  return (
    <ModuleHostStateProvider value={state}>
      <ModuleFailures.Provider value={failures}>
        <PathFollower value={follow}>{children}</PathFollower>
      </ModuleFailures.Provider>
    </ModuleHostStateProvider>
  );
}
