import { useState } from 'react';
import { PresentedSurface } from '#ui/lib/surface/presented-surface.component';
import type { MenuSurfaceProps } from './menu-entries.component';
import { MenuPanel } from './menu-panel.component';
import { useMenuSheet } from './menu-sheet.hook';
import { MenuSurfaceDialog } from './menu-surface-dialog.component';
import { MenuSurfaceSheet } from './menu-surface-sheet.component';

function MenuModal(props: Readonly<MenuSurfaceProps>) {
  const sheet = useMenuSheet(props);
  return sheet ? <MenuSurfaceSheet sheet={sheet} {...props} /> : <MenuSurfaceDialog {...props} />;
}

/** The menu in the face its presentation resolves to, drawn from its first
 *  opening on: a list of rows that each have a menu costs none of them. */
function MenuSurface(props: Readonly<MenuSurfaceProps>) {
  const [drawn, setDrawn] = useState(props.open);
  if (props.open && !drawn) {
    setDrawn(true);
  }
  if (!drawn) {
    return null;
  }
  return <PresentedSurface props={props} dialog={MenuModal} panel={MenuPanel} />;
}

export { MenuSurface };
