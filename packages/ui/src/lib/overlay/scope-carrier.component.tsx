import type { ReactNode } from 'react';
import { WindowZoom } from '#ui/lib/layout/window-zoom.component';
import { FrostGround } from '#ui/lib/surface/frost-ground.component';

/** Native styles resolve through context, which a portal keeps. What a native
 *  modal's own root does lose is the window's zoom, so it is laid on again. The
 *  frost its trigger sits on stays behind: the content is over the page. */
export function ScopeCarrier({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <FrostGround value={false}>
      <WindowZoom>{children}</WindowZoom>
    </FrostGround>
  );
}
