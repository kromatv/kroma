import { useAdminHost } from '@kromatv/module-sdk';
import { useMemo } from 'react';
import { createAdminApi } from '#admin/shared/module-api/module-api';

/** The admin module API on the console's client, built once per client. */
export function useModuleApi() {
  const { client } = useAdminHost();
  return useMemo(() => createAdminApi(client), [client]);
}
