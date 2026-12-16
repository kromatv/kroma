import { type ReactNode, useId, useMemo, useRef } from 'react';
import type { View } from 'react-native';
import { Button, type ButtonProps } from '#ui/components/atoms/button';
import { BesidePopup } from '#ui/lib/popup/beside-popup.component';
import { useControl } from '#ui/lib/control';
import { useDeliberateHover } from '#ui/lib/pointer/deliberate-hover.hook';
import { useEscapeKey } from '#ui/lib/keys/escape-key.hook';
import type { AnchorAlign, AnchorSide } from '#ui/lib/popup/place-beside';
import { Slot } from '#ui/lib/parts/slot.component';
import {
  HoverCardContext,
  type HoverCardOpenDetails,
  type HoverCardState,
  hoverCardControl,
  useDelayedOpen,
  useHoverCard,
} from './hover-card-context';

interface HoverCardRootProps {
  open?: boolean;
  defaultOpen?: boolean;
  /** `details.reason` says what opened or closed it; `details.cancel()` keeps
   *  it as it was. */
  onOpenChange?: (open: boolean, details: HoverCardOpenDetails) => void;
  /** How long the pointer rests on the trigger, or the trigger holds the
   *  focus, before the card opens, in ms. Defaults to 700. */
  openDelay?: number;
  /** How long the card stays once the pointer leaves it and its trigger, or
   *  the trigger loses the focus, in ms. Defaults to 300. */
  closeDelay?: number;
  /** A <HoverCard.Trigger> and a <HoverCard.Popup>, anywhere under the Root. */
  children: ReactNode;
}

function Root({ children, ...props }: Readonly<HoverCardRootProps>) {
  const [{ open, setOpen, openDelay, closeDelay }] = useControl(hoverCardControl, props);
  const anchor = useRef<View>(null);
  const { openSoon, closeSoon, stay } = useDelayedOpen(setOpen, { openDelay, closeDelay });
  useEscapeKey(anchor, open ? () => setOpen(false, 'escape') : null);
  const state = useMemo<HoverCardState>(
    () => ({ open, anchor, openSoon, closeSoon, stay }),
    [open, openSoon, closeSoon, stay],
  );
  return <HoverCardContext value={state}>{children}</HoverCardContext>;
}

interface HoverCardTriggerProps extends Omit<
  ButtonProps,
  'onHoverIn' | 'onHoverOut' | 'onFocus' | 'onBlur' | 'ref' | 'asChild'
> {
  /** Hands the trigger's hover, focus and anchor to the one element in
   *  `children`, a control of your own, instead of drawing a button. */
  asChild?: boolean;
}

/** What the card previews, and what it hangs off. The card opens while the
 *  pointer rests on it or while it holds the focus. */
function Trigger({ asChild = false, children, ...button }: Readonly<HoverCardTriggerProps>) {
  const { anchor, openSoon, closeSoon } = useHoverCard('Trigger');
  const hovering = useRef(false);
  const openOnRest = useDeliberateHover((reason: 'hover') => {
    if (hovering.current) {
      openSoon(reason);
    }
  });
  const bind = {
    ref: anchor,
    onHoverIn: () => {
      hovering.current = true;
      openOnRest('hover');
    },
    onHoverOut: () => {
      hovering.current = false;
      closeSoon('hover');
    },
    onFocus: () => openSoon('focus'),
    onBlur: () => closeSoon('focus'),
  };
  if (asChild) {
    return <Slot {...bind}>{children}</Slot>;
  }
  return (
    <Button {...button} {...bind}>
      {children}
    </Button>
  );
}

interface HoverCardPopupProps {
  /** The edge of the trigger the card hangs off, defaulting to `bottom`. It
   *  moves to the opposite edge when its own has no room. */
  side?: AnchorSide;
  /** Which end of the trigger the card lines up with, defaulting to `center`. */
  align?: AnchorAlign;
  children: ReactNode;
}

/** The card, mounted above the page while it is open. It is never a focus
 *  stop: the focus stays on the trigger, and the pointer may cross into it
 *  without closing it. */
function Popup({ side = 'bottom', align = 'center', children }: Readonly<HoverCardPopupProps>) {
  const card = useHoverCard('Popup');
  if (!card.open) {
    return null;
  }
  return (
    <Card card={card} side={side} align={align}>
      {children}
    </Card>
  );
}

function Card({
  card,
  side,
  align,
  children,
}: Readonly<
  Required<Omit<HoverCardPopupProps, 'children'>> & { card: HoverCardState; children: ReactNode }
>) {
  const box = useRef<View>(null);
  const id = useId();
  return (
    <BesidePopup
      anchor={card.anchor}
      box={box}
      side={side}
      align={align}
      nativeID={`${id}-card`}
      onPointerEnter={card.stay}
      onPointerLeave={() => card.closeSoon('hover')}
    >
      {children}
    </BesidePopup>
  );
}

/**
 * A rich preview of what its trigger names, shown while the pointer rests on
 * the trigger or the trigger holds the focus. It carries nothing a reader needs
 * to act on.
 *
 * ```tsx
 * <HoverCard.Root openDelay={10} closeDelay={100}>
 *   <HoverCard.Trigger variant="ghost" label="Hover Here" />
 *   <HoverCard.Popup>
 *     <Text variant="label">@nextjs</Text>
 *   </HoverCard.Popup>
 * </HoverCard.Root>
 * ```
 */
const HoverCard = { Root, Trigger, Popup };

export type { HoverCardOpenDetails, HoverCardOpenReason } from './hover-card-context';
export type { HoverCardPopupProps, HoverCardRootProps, HoverCardTriggerProps };
export { HoverCard };
