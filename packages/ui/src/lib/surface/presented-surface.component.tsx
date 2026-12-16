import type { ComponentType } from 'react';
import { type SurfacePresentation, useSurfacePresentation } from './surface-presentation.hook';

interface PresentedSurfaceProps<P extends { open: boolean; presentation?: SurfacePresentation }> {
  props: P;
  dialog: ComponentType<P>;
  panel: ComponentType<P>;
}

/** An anchored surface in the face its presentation resolves to: the dialog,
 *  mounted for its own open and close, or the panel, mounted only while open. */
function PresentedSurface<P extends { open: boolean; presentation?: SurfacePresentation }>({
  props,
  dialog: Dialog,
  panel: Panel,
}: Readonly<PresentedSurfaceProps<P>>) {
  if (useSurfacePresentation(props.presentation) === 'dialog') {
    return <Dialog {...props} />;
  }
  return props.open ? <Panel {...props} /> : null;
}

export { PresentedSurface };
