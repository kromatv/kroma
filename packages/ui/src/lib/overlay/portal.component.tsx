import type { ReactNode } from 'react';

function Portal({ children }: Readonly<{ children: ReactNode }>) {
  return <>{children}</>;
}

/** Web-only: see `portal.component.web.tsx`. Native draws in place either way. */
function PortalHost({ children }: Readonly<{ container: Element | null; children: ReactNode }>) {
  return <>{children}</>;
}

export { Portal, PortalHost };
