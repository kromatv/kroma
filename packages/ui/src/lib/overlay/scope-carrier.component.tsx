import type { ReactNode } from 'react';
import { WindowZoom } from '#ui/lib/layout/window-zoom.component';

/** Native styles resolve through context, which a portal keeps. What a native
 *  modal's own root does lose is the window's zoom, so it is laid on again. */
export function ScopeCarrier({ children }: Readonly<{ children: ReactNode }>) {
  return <WindowZoom>{children}</WindowZoom>;
}
