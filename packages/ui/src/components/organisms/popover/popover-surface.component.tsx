import { type ReactNode, useId, useRef } from 'react';
import type { View } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { useDialogEntryFocus } from '#ui/components/organisms/dialog/dialog-entry-focus.hook';
import { Dialog } from '#ui/components/organisms/dialog';
import { BesidePopup } from '#ui/lib/beside-popup.component';
import { useEscapeKey } from '#ui/lib/escape-key.hook';
import { usePointerDriving } from '#ui/lib/input-source';
import { namingProps } from '#ui/lib/naming-props';
import type { AnchorAlign, AnchorSide } from '#ui/lib/place-beside';
import { SURFACE_WIDTH, type SurfaceWidth } from '#ui/lib/surface-shell';
import { PopoverContext, type PopoverState } from './popover-context';

interface PopoverSurfaceProps {
  popover: PopoverState;
  side: AnchorSide;
  align: AnchorAlign;
  width: SurfaceWidth | undefined;
  children: ReactNode;
}

const GAP = 16;

function namingOf(popover: PopoverState) {
  return namingProps({
    title: popover.label,
    titleId: popover.label ? undefined : popover.titleId,
    descriptionId: popover.subtitleId,
  });
}

export function PopoverPanel({
  popover,
  side,
  align,
  width,
  children,
}: Readonly<PopoverSurfaceProps>) {
  const box = useRef<View>(null);
  const id = useId();
  useDialogEntryFocus(box);
  useEscapeKey(box, () => popover.setOpen(false, 'escape'));
  return (
    <BesidePopup
      {...namingOf(popover)}
      anchor={popover.anchor}
      box={box}
      side={side}
      align={align}
      width={width ? SURFACE_WIDTH[width] : undefined}
      nativeID={`${id}-popup`}
      role="dialog"
      onOutside={() => popover.setOpen(false, 'outside')}
    >
      {children}
    </BesidePopup>
  );
}

export function PopoverDialog({
  popover,
  width,
  children,
}: Readonly<Omit<PopoverSurfaceProps, 'side' | 'align'>>) {
  const pointerDriving = usePointerDriving();
  return (
    <Dialog.Root
      open={popover.open}
      onClose={() => popover.setOpen(false, pointerDriving() ? 'outside' : 'back')}
      title={popover.label}
      titleHidden
      width={width ?? 'sm'}
    >
      <PopoverContext value={popover}>
        <Box gap={GAP}>{children}</Box>
      </PopoverContext>
    </Dialog.Root>
  );
}
