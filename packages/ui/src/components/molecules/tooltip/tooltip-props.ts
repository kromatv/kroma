import type { ReactNode } from 'react';
import type { AnchorSide } from '#ui/lib/popup/place-beside';

/** What `<Tooltip>` takes. */
export interface TooltipProps {
  /** Already translated. */
  label: string;
  /** The edge of the child the bubble sits on, defaulting to `top`, which moves
   *  under a child at the top of the window. */
  side?: AnchorSide;
  /** Keycaps drawn after the label: the <Kbd>s of the shortcut that does the same. */
  shortcut?: ReactNode;
  children: ReactNode;
}
