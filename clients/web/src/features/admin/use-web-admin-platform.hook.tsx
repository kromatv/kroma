import type { AdminPlatform, AdminTarget } from '@kromatv/admin';
import { useRouter } from '@tanstack/react-router';
import { useMemo } from 'react';
import type { ViewProps } from 'react-native';
import { RouteLink } from '#web/shared/ui/route-link.component';

function AdminRouteLink({ to, params, search, ...host }: Readonly<AdminTarget & ViewProps>) {
  return <RouteLink to={to} params={params} search={search} {...host} />;
}

/** The console's services on the web: a link is a route the browser follows. */
export function useWebAdminPlatform(): AdminPlatform {
  const router = useRouter();
  return useMemo(
    () => ({
      Link: AdminRouteLink,
      open: (target: AdminTarget) => void router.navigate(target),
    }),
    [router],
  );
}
