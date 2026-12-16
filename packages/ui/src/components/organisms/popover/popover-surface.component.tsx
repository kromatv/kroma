import { type ReactNode, useId, useRef } from 'react';
import { useWindowDimensions, type View } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { useDialogEntryFocus } from '#ui/components/organisms/dialog/dialog-entry-focus.hook';
import { Dialog } from '#ui/components/organisms/dialog';
import { BesidePopup } from '#ui/lib/popup/beside-popup.component';
import { useEscapeKey } from '#ui/lib/keys/escape-key.hook';
import { usePointerDriving } from '#ui/lib/input/input-source';
import { namingProps } from '#ui/lib/a11y/naming-props';
import type { AnchorAlign, AnchorSide } from '#ui/lib/popup/place-beside';
import { dialogPad, SURFACE_WIDTH, type SurfaceWidth } from '#ui/lib/surface/surface-shell';
import { PopoverContext, type PopoverState } from './popover-context';

interface PopoverSurfaceProps {
  popover: PopoverState;
  side: AnchorSide;
  align: AnchorAlign;
  width: SurfaceWidth | number | undefined;
  children: ReactNode;
}

const GAP = 16;
const STEPS: readonly SurfaceWidth[] = ['xs', 'sm', 'md', 'lg', 'xl', '2xl'];

function stepOf(width: SurfaceWidth | number, pad: number): SurfaceWidth {
  if (typeof width !== 'number') {
    return width;
  }
  return STEPS.find((step) => SURFACE_WIDTH[step] >= width + 2 * pad) ?? '2xl';
}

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
      width={width === undefined ? undefined : SURFACE_WIDTH[stepOf(width, GAP)]}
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
  const pad = dialogPad(useWindowDimensions().width);
  return (
    <Dialog.Root
      open={popover.open}
      onClose={() => popover.setOpen(false, pointerDriving() ? 'outside' : 'back')}
      title={popover.label}
      titleHidden
      width={width === undefined ? 'sm' : stepOf(width, pad)}
    >
      <PopoverContext value={popover}>
        <Box gap={GAP}>{children}</Box>
      </PopoverContext>
    </Dialog.Root>
  );
}
