import { ModuleRouteOutlet, ModuleUnavailable } from '@kromatv/module-sdk';
import { useLocalSearchParams } from 'expo-router';
import { Fragment } from 'react';
import { ConsoleScreen } from '#mobile/components/console-screen.component';
import { modulePagePath } from '#mobile/lib/modules/module-page-path';

/** The page a module registered at the path the address names, in the
 *  console's frame. */
export default function AdminModulePage() {
  const path = modulePagePath(useLocalSearchParams<{ path?: string | string[] }>().path);
  return (
    <ConsoleScreen>
      <ModuleRouteOutlet path={path} notFound={<ModuleUnavailable />} frame={Fragment} />
    </ConsoleScreen>
  );
}
