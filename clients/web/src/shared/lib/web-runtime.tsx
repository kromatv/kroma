import { useRequiredContext } from '@kromatv/ui/kit';
import { createContext, type ReactNode } from 'react';
import type { WebRuntime } from './create-web-runtime';

const Context = createContext<WebRuntime | null>(null);
export function WebRuntimeProvider({
  value,
  children,
}: Readonly<{ value: WebRuntime; children?: ReactNode }>) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
/** Root API state is shared by the router's loaders and the rendered auth tree. */
export function useWebRuntime(): WebRuntime {
  return useRequiredContext(Context, 'WebRuntimeProvider is required');
}
export function useKromaClient() {
  return useWebRuntime().client;
}
