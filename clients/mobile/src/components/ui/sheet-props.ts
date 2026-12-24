import type { SurfaceWidth } from '@kromatv/ui/kit';
import type { ReactNode, Ref } from 'react';

/** Opens and closes a `<SheetModal>`, whichever way the window draws it.
 *  `dismiss` runs `then` once nothing of the sheet is left on screen, so
 *  `then` may open another one. */
export interface SheetHandle {
  present(): void;
  dismiss(then?: () => void): void;
}

export type SheetKeyboard = 'interactive' | 'extend';

/** `title` names the sheet to assistive tech. `share` holds a sheet whose
 *  content scrolls at that share of the window's height; without it the sheet
 *  is as tall as its content, and a dialog always is, up to the window. With
 *  `keyboard="extend"` a dialog keeps its full height, so a list that filters
 *  as one types does not resize under the field. */
export interface SheetModalProps {
  ref?: Ref<SheetHandle>;
  title: string;
  share?: `${number}%`;
  width?: SurfaceWidth;
  keyboard?: SheetKeyboard;
  onPresent?(): void;
  onDismiss?(): void;
  children: ReactNode;
}
