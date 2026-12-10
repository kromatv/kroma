import type { ServerInfo } from '@kromatv/client/media';
import { createContext, useContext } from 'react';

export interface AdminCtx {
  serverInfo: ServerInfo | null;
}

export const AdminContext = createContext<AdminCtx>({ serverInfo: null });

/** The console's shared data surface: the server every page reports on, none
 *  until it answers. */
export function useAdmin(): AdminCtx {
  return useContext(AdminContext);
}
