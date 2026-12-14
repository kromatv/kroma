import { KromaApiError } from '@kromatv/client';
import type { ReactNode } from 'react';
import { Denied } from './admin/denied.component';
import { ModuleFailed, ModuleLoading } from './admin/page-states.component';
import { type ModuleFailure, ModuleFrame } from './module-frame.component';

function pageFailure({ error, retry }: ModuleFailure): ReactNode {
  if (error instanceof KromaApiError && error.status === 403) {
    return <Denied />;
  }
  return <ModuleFailed error={error} retry={retry} />;
}

/** What the host renders a module's page in: the module's scope, its loading
 *  state while the page's code or data is on its way, and its failure, or the
 *  access-denied panel when a route answered `403`, should either fail. */
export function ModulePageFrame({
  moduleId,
  children,
}: Readonly<{ moduleId: string; children: ReactNode }>) {
  return (
    <ModuleFrame moduleId={moduleId} loading={<ModuleLoading />} failure={pageFailure}>
      {children}
    </ModuleFrame>
  );
}
