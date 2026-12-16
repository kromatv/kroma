import type { RefObject } from 'react';
import type { View } from 'react-native';
import { type ChangeDetails, type ControlOf, defineControl, type ReasonOf } from '#ui/lib/control';
import { partContext } from '#ui/lib/parts/part-context';
import type { SurfacePresentation } from '#ui/lib/surface/surface-presentation.hook';

const popoverControl = defineControl('popover', {
  state: { open: false },
  actions: { toggle: ({ open }) => ({ open: !open }) },
  reasons: ['outside', 'escape', 'back'],
});

/** Why the popover opened or closed: `toggle` is a press of the trigger,
 *  `back` the remote's Back button, and `set` a setter called without a
 *  reason, which is what a developer tool's call carries. */
type PopoverOpenReason = ReasonOf<typeof popoverControl>;

type PopoverOpenDetails = ChangeDetails<PopoverOpenReason>;

type PopoverState = Pick<ControlOf<typeof popoverControl>, 'open' | 'setOpen' | 'toggle'> & {
  label: string | undefined;
  presentation: SurfacePresentation;
  anchor: RefObject<View | null>;
  titleId: string;
  subtitleId: string;
};

const [PopoverContext, usePopover] = partContext<PopoverState>('Popover.Root');

export type { PopoverOpenDetails, PopoverOpenReason, PopoverState };
export { PopoverContext, popoverControl, usePopover };
