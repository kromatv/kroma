import { useContext } from 'react';
import { useModalSurface } from '#ui/lib/overlay/modal-surface.hook';
import { CornerClose, type SurfaceCloseProps } from '#ui/lib/surface/surface-head.component';
import { Actions } from './dialog-actions.component';
import { Footer, Header, Media, Panel, ShellContext } from './dialog-parts.component';
import type { DialogRootProps } from './dialog-props';
import { DialogSurface } from './dialog-surface.component';

function Root({ open, onClose, ...panel }: Readonly<DialogRootProps>) {
  return useModalSurface({ open, onClose, animationType: 'fade' }, (hold) => (
    <DialogSurface {...panel} {...hold} onClose={onClose} />
  ));
}

function Close(button: Readonly<SurfaceCloseProps>) {
  const { pad } = useContext(ShellContext);
  return <CornerClose {...button} pad={{ x: pad, y: pad }} />;
}

/**
 * The modal panel. The Root takes `title` / `description`, which name it to
 * assistive tech and draw the ordinary header; the parts arrange a panel that
 * needs a header of its own, or a footer:
 *
 * ```tsx
 * <Dialog.Root open onClose={close} title="Supprimer">
 *   <Text>…</Text>
 *   <Dialog.Actions … />
 * </Dialog.Root>
 *
 * <Dialog.Root open onClose={close}>
 *   <Dialog.Header>…</Dialog.Header>
 *   <Dialog.Panel>…</Dialog.Panel>
 *   <Dialog.Footer><Dialog.Actions … /></Dialog.Footer>
 * </Dialog.Root>
 * ```
 *
 * Either way only `Panel` scrolls; the header and the footer stay put. A
 * `Media` written as a direct child heads the header the Root draws.
 * `Actions` written as a direct child is pinned at the foot; `Footer` is that
 * shelf, for a panel that puts something above its buttons there.
 *
 * A panel with an `onClose` always shows a way out. A cancel in its `Actions`
 * is one; without it, a close button stands in the panel's corner, drawn even
 * where the title is hidden. `Close` is that button, for a header of your own:
 * write it last in a row that starts at the top. A television has Back and gets none.
 */
const Dialog = { Root, Header, Panel, Footer, Actions, Media, Close };

export type { SurfaceCloseProps as DialogCloseProps } from '#ui/lib/surface/surface-head.component';
export type { DialogMediaProps, DialogMediaTone } from './dialog-parts.component';
export type { DialogRootProps } from './dialog-props';
export { Dialog };
