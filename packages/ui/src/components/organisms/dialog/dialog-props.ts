import type { ReactNode } from 'react';
import type { SurfaceWidth } from '#ui/lib/surface/surface-shell';

export interface DialogRootProps {
  open: boolean;
  onClose?: () => void;
  title?: string;
  description?: string;
  /** The panel's bands: a `<Dialog.Header>`, a `<Dialog.Panel>` and a
   *  `<Dialog.Footer>`, each optional, and a `<Dialog.Media>` that heads the
   *  header the Root draws. Anything else is the panel's content. */
  children?: ReactNode;
  /** The panel's step on the kit's width ladder, named for the densest thing it
   *  holds rather than measured in pixels. See {@link SURFACE_WIDTH}. */
  width?: SurfaceWidth;
  /** Take the full height the window allows, so content that changes height
   *  (a tabbed list) does not move the header under the pointer. */
  fullHeight?: boolean;
  /** Panel padding, defaulting to the step the window is wide enough for (see
   *  {@link dialogPad}). 0 hands the surface to content that owns its own
   *  layout (a routed detail sheet); such a dialog names itself via `title`
   *  even though nothing visible renders it. */
  pad?: number;
  /** Keep `title` as the accessible name only; the visible header is the
   *  content's own. A panel nothing else closes shows it beside its close
   *  button. */
  titleHidden?: boolean;
}
