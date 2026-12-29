import type { KromaClient } from '@kromatv/client';
import { useRequiredContext } from '@kromatv/ui/kit';
import { createContext } from 'react';

/** The client of the server this television reached, null until it reached one. */
export const TvClientContext = createContext<KromaClient | null>(null);

/** The KromaClient; throws if read before a server is reached. */
export function useClient(): KromaClient {
  return useRequiredContext(TvClientContext, 'useClient() called before the server was reached');
}
