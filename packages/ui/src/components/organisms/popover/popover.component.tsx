import { type ReactNode, useId, useMemo, useRef } from 'react';
import type { View } from 'react-native';
import { Button, type ButtonProps } from '#ui/components/atoms/button';
import { useControl } from '#ui/lib/control';
import type { AnchorAlign, AnchorSide } from '#ui/lib/popup/place-beside';
import { Slot } from '#ui/lib/parts/slot.component';
import {
  type SurfacePresentation,
  useSurfacePresentation,
} from '#ui/lib/surface/surface-presentation.hook';
import type { SurfaceWidth } from '#ui/lib/surface/surface-shell';
import {
  PopoverContext,
  type PopoverOpenDetails,
  type PopoverState,
  popoverControl,
  usePopover,
} from './popover-context';
import { Header, Subtitle, Title } from './popover-parts.component';
import { PopoverDialog, PopoverPanel } from './popover-surface.component';

interface PopoverRootProps {
  /** Names the popup and draws nothing. Absent, a <Popover.Title> names it. */
  label?: string;
  open?: boolean;
  defaultOpen?: boolean;
  /** `details.reason` says what opened or closed it; `details.cancel()` keeps
   *  it as it was. */
  onOpenChange?: (open: boolean, details: PopoverOpenDetails) => void;
  /** Where the popup appears: `auto` (the default) asks the shell, and then
   *  the platform - a dialog under a D-pad, a panel beside the trigger under a
   *  pointer. Naming one overrides both. */
  presentation?: SurfacePresentation;
  /** A <Popover.Trigger> and a <Popover.Popup>, anywhere under the Root. */
  children: ReactNode;
}

function Root({ label, presentation = 'auto', children, ...props }: Readonly<PopoverRootProps>) {
  const [{ open, setOpen, toggle }] = useControl(popoverControl, props);
  const anchor = useRef<View>(null);
  const id = useId();
  const state = useMemo<PopoverState>(
    () => ({
      open,
      setOpen,
      toggle,
      label,
      presentation,
      anchor,
      titleId: `${id}-title`,
      subtitleId: `${id}-subtitle`,
    }),
    [open, setOpen, toggle, label, presentation, id],
  );
  return <PopoverContext value={state}>{children}</PopoverContext>;
}

interface PopoverTriggerProps extends Omit<
  ButtonProps,
  'onPress' | 'expanded' | 'ref' | 'asChild'
> {
  /** Hands the trigger's press, its anchor and its open state to the one
   *  element in `children`, a control of your own, instead of drawing a button. */
  asChild?: boolean;
}

/** What opens and closes the popup, and what it hangs off. A button unless
 *  `asChild` hands the part to a control of your own. */
function Trigger({ asChild = false, children, ...button }: Readonly<PopoverTriggerProps>) {
  const { open, toggle, anchor } = usePopover('Trigger');
  if (asChild) {
    return (
      <Slot ref={anchor} expanded={open} onPress={toggle}>
        {children}
      </Slot>
    );
  }
  return (
    <Button {...button} ref={anchor} expanded={open} onPress={toggle}>
      {children}
    </Button>
  );
}

interface PopoverPopupProps {
  /** The edge of the trigger the panel hangs off, defaulting to `bottom`. It
   *  moves to the opposite edge when its own has no room. */
  side?: AnchorSide;
  /** Which end of the trigger the panel lines up with, defaulting to `center`. */
  align?: AnchorAlign;
  /** A step on the overlay ladder, or the px width of what it holds, which
   *  takes the narrowest step that fits it. Absent, the panel is as wide as
   *  what it holds, up to `xs`, and the dialog is `sm`. */
  width?: SurfaceWidth | number;
  children: ReactNode;
}

/** The floating box, mounted above the page while the popover is open: beside
 *  the trigger under a pointer, in a dialog under a D-pad. */
function Popup({
  side = 'bottom',
  align = 'center',
  width,
  children,
}: Readonly<PopoverPopupProps>) {
  const popover = usePopover('Popup');
  const presentation = useSurfacePresentation(popover.presentation);
  if (presentation === 'dialog') {
    return (
      <PopoverDialog popover={popover} width={width}>
        {children}
      </PopoverDialog>
    );
  }
  if (!popover.open) {
    return null;
  }
  return (
    <PopoverPanel popover={popover} side={side} align={align} width={width}>
      {children}
    </PopoverPanel>
  );
}

/**
 * A floating panel anchored to its trigger, holding anything: a short form, a
 * few facts.
 *
 * ```tsx
 * <Popover.Root>
 *   <Popover.Trigger variant="outline" label="Open popover" />
 *   <Popover.Popup align="start">
 *     <Popover.Header>
 *       <Popover.Title>Dimensions</Popover.Title>
 *       <Popover.Subtitle>Set the dimensions for the layer.</Popover.Subtitle>
 *     </Popover.Header>
 *   </Popover.Popup>
 * </Popover.Root>
 * ```
 */
const Popover = { Root, Trigger, Popup, Header, Title, Subtitle };

export type { PopoverOpenDetails, PopoverOpenReason } from './popover-context';
export type { PopoverPopupProps, PopoverRootProps, PopoverTriggerProps };
export { Popover };
