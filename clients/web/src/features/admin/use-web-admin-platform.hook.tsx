import {
  type AdminPlatform,
  type AdminTarget,
  type CurrentProps,
  type LinkHandOver,
  type PickedFile,
  targetHref,
} from '@kromatv/admin';
import { ModuleSettingsPanels } from '@kromatv/module-sdk';
import { useMatchRoute, useRouter } from '@tanstack/react-router';
import { useMemo } from 'react';
import type { ViewProps } from 'react-native';
import { RouteLeaveGuard } from '#web/features/admin/route-leave-guard.component';
import { useRefreshModules } from '#web/modules/module-host-provider.component';
import { copyText } from '#web/shared/lib/device/copy-text';
import { pickFile } from '#web/shared/lib/device/pick-file';
import { saveFile } from '#web/shared/lib/device/save-file';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

function AdminRouteLink({ to, params, search, ...host }: Readonly<AdminTarget & ViewProps>) {
  return <RouteLink to={to} params={params} search={search} {...host} />;
}

function RouteCurrent({ link: { exact = false, ...target }, children }: Readonly<CurrentProps>) {
  const matchRoute = useMatchRoute();
  return children(
    matchRoute({ to: targetHref({ ...target, search: undefined }), fuzzy: !exact }) !== false,
  );
}

const COPY: LinkHandOver = { kind: 'copy', run: copyText };

function openPage(url: string) {
  window.open(url, '_blank', 'noopener');
}
const ORIGIN = globalThis.location?.origin ?? '';

const FILES: Pick<AdminPlatform, 'pickImage' | 'pickFile' | 'saveFile'> = {
  pickImage: () => pickFile('image/*'),
  pickFile: async (kinds): Promise<PickedFile | null> => {
    const file = await pickFile(kinds.join(','));
    return file && { name: file.name, data: file };
  },
  saveFile: (data, name) => {
    saveFile(data, name);
    return Promise.resolve(true);
  },
};

/** The console's services on the web: a link is a route the browser follows,
 *  the page shown is the route matched, a page of another site opens in a new
 *  tab, a link handed over goes to the clipboard, a file comes from the file
 *  chooser, one kept is a download, a page with changes not saved yet holds
 *  the router and the tab, and the module frontends reload after a change and
 *  draw their settings panels. */
export function useWebAdminPlatform(): AdminPlatform {
  const router = useRouter();
  const refreshModules = useRefreshModules();
  return useMemo(
    () => ({
      Link: AdminRouteLink,
      open: (target: AdminTarget) => void router.navigate(target),
      openPage,
      Current: RouteCurrent,
      handOver: COPY,
      origin: ORIGIN,
      ...FILES,
      LeaveGuard: RouteLeaveGuard,
      refreshModules,
      ModulePanels: ModuleSettingsPanels,
    }),
    [router, refreshModules],
  );
}
