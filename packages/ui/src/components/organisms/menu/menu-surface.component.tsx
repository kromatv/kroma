// The one thing that picks between <Menu>'s two presentations of its items:
// the dialog a D-pad drives, and the anchored panel a pointer drives.

import { PresentedSurface } from '#ui/lib/surface/presented-surface.component';
import type { MenuSurfaceProps } from './menu-entries.component';
import { MenuPanel } from './menu-panel.component';
import { MenuSurfaceDialog } from './menu-surface-dialog.component';

function MenuSurface(props: Readonly<MenuSurfaceProps>) {
  return <PresentedSurface props={props} dialog={MenuSurfaceDialog} panel={MenuPanel} />;
}

export { MenuSurface };
