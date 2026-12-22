import { Portal } from '#ui/lib/overlay/portal.component';
import type { PopupLayerProps } from './popup-layer.component';

export type { PopupLayerProps };

/** The layer an anchored popup is placed in: the end of the document, where no
 *  ancestor's transform or clipping reaches it. */
export function PopupLayer({ children }: Readonly<PopupLayerProps>) {
  return <Portal>{children}</Portal>;
}
