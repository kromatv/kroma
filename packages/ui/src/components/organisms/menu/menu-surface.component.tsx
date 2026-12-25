import { PresentedSurface } from '#ui/lib/surface/presented-surface.component';
import type { MenuSurfaceProps } from './menu-entries.component';
import { MenuPanel } from './menu-panel.component';
import { MenuSurfaceDialog } from './menu-surface-dialog.component';

function MenuSurface(props: Readonly<MenuSurfaceProps>) {
  return <PresentedSurface props={props} dialog={MenuSurfaceDialog} panel={MenuPanel} />;
}

export { MenuSurface };
