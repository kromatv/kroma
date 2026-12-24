// The modal panel (confirmations, PIN entry, track pickers), on all four targets.
// On a TV it locks the navigator behind it and mounts its own, so the remote
// cannot reach (or fire OK on) anything under the panel.

import { useModalSurface } from '#ui/lib/overlay/modal-surface.hook';
import { Actions } from './dialog-actions.component';
import { Footer, Header, Media, Panel } from './dialog-parts.component';
import type { DialogRootProps } from './dialog-props';
import { DialogSurface } from './dialog-surface.component';

function Root({ open, onClose, ...panel }: Readonly<DialogRootProps>) {
  return useModalSurface({ open, onClose, animationType: 'fade' }, (hold) => (
    <DialogSurface {...panel} {...hold} onClose={onClose} />
  ));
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
 */
const Dialog = { Root, Header, Panel, Footer, Actions, Media };

export type { DialogMediaProps, DialogMediaTone } from './dialog-parts.component';
export type { DialogRootProps } from './dialog-props';
export { Dialog };
