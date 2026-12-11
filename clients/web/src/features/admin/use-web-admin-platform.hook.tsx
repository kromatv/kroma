import type { AdminPlatform, AdminTarget, LinkHandOver } from '@kromatv/admin';
import { useRouter } from '@tanstack/react-router';
import { useMemo } from 'react';
import type { ViewProps } from 'react-native';
import { copyText } from '#web/shared/lib/copy-text';
import { pickImage } from '#web/shared/lib/pick-image';
import { RouteLink } from '#web/shared/ui/route-link.component';

function AdminRouteLink({ to, params, search, ...host }: Readonly<AdminTarget & ViewProps>) {
  return <RouteLink to={to} params={params} search={search} {...host} />;
}

const COPY: LinkHandOver = { kind: 'copy', run: copyText };
const ORIGIN = globalThis.location?.origin ?? '';

/** The console's services on the web: a link is a route the browser follows,
 *  a link handed over goes to the clipboard, and an image comes from the file
 *  chooser. */
export function useWebAdminPlatform(): AdminPlatform {
  const router = useRouter();
  return useMemo(
    () => ({
      Link: AdminRouteLink,
      open: (target: AdminTarget) => void router.navigate(target),
      handOver: COPY,
      origin: ORIGIN,
      pickImage,
    }),
    [router],
  );
}
