import { useStyles } from '#ui/core/styles';
import { fontSizes as textSizes } from '#ui/core/tokens';

import type { TextDirection } from '@kromatv/i18n';
import {
  type ReactNode,
  type RefObject,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { styles } from '#ui/core';
import { classes } from '#ui/lib/style/classed';
import { useDirection } from '#ui/lib/language/direction';
import { followWindow } from '#ui/lib/popup/anchored-panel';
import { OVERLAY_Z } from '#ui/lib/overlay/overlay-z';
import { Portal } from '#ui/lib/overlay/portal.component';
import type { AnchorSide } from '#ui/lib/popup/place-beside';
import type { TooltipProps } from './tooltip-props';
import { useTooltipTrigger } from './tooltip-trigger.hook';

const GAP = 8;
const ROOM_ABOVE = 48;

interface Spot {
  left: number;
  top: number;
  transform: string | undefined;
}

type Edge = 'top' | 'bottom' | 'left' | 'right';

const SPOTS: Record<Edge, (rect: DOMRect) => Spot> = {
  top: (rect) => ({ left: rect.left + rect.width / 2, top: rect.top - GAP, transform: undefined }),
  bottom: (rect) => ({
    left: rect.left + rect.width / 2,
    top: rect.bottom + GAP,
    transform: 'translateX(-50%)',
  }),
  left: (rect) => ({
    left: rect.left - GAP,
    top: rect.top + rect.height / 2,
    transform: 'translate(-100%, -50%)',
  }),
  right: (rect) => ({
    left: rect.right + GAP,
    top: rect.top + rect.height / 2,
    transform: 'translateY(-50%)',
  }),
};

function edgeOf(rect: DOMRect, side: AnchorSide, direction: TextDirection): Edge {
  if (side === 'top') {
    return rect.top < ROOM_ABOVE ? 'bottom' : 'top';
  }
  if (side === 'bottom') {
    return 'bottom';
  }
  return (side === 'start') === (direction === 'ltr') ? 'left' : 'right';
}

function spotBeside(rect: DOMRect, side: AnchorSide, direction: TextDirection): Spot {
  return SPOTS[edgeOf(rect, side, direction)](rect);
}

const sDefinition = styles({
  wrap: { display: 'inline-flex' },
  tip: {
    position: 'fixed',
    transform: [{ translateX: '-50%' }, { translateY: '-100%' }],
    zIndex: OVERLAY_Z.tooltip,
    width: 'max-content',
    maxWidth: 280,
    py: 6,
    px: 10,
    radius: 'sm',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'borderStrong',
    bg: 'surface2',
    color: 'text',
    fontSize: textSizes.caption,
    fontWeight: '600',
    lineHeight: '1.4',
    pointerEvents: 'none',
    display: 'flex',
    row: true,
    align: 'center',
    gap: 8,
  },
});
function spotOf(
  box: RefObject<HTMLSpanElement | null>,
  side: AnchorSide,
  direction: TextDirection,
): Spot | null {
  const rect = box.current?.getBoundingClientRect();
  return rect ? spotBeside(rect, side, direction) : null;
}

function useFollowedSpot(place: (() => Spot | null) | null): Spot | null {
  const [spot, setSpot] = useState<Spot | null>(null);
  const settle = useEffectEvent(() => setSpot(place?.() ?? null));
  const open = place !== null;
  useLayoutEffect(() => (open ? followWindow(() => settle()) : undefined), [open]);
  return open ? spot : null;
}

function TooltipBubble({ label, side = 'top', shortcut, children }: Readonly<TooltipProps>) {
  const s = useStyles(sDefinition);
  const direction = useDirection();
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  const { open, triggerProps } = useTooltipTrigger();
  const spot = useFollowedSpot(open ? () => spotOf(box, side, direction) : null);

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- the wrapper only watches hover/focus travelling through it; the child stays the interactive element.
    <span
      ref={box}
      className={classes(s.wrap)}
      data-hoverable="true"
      aria-describedby={spot ? id : undefined}
      {...triggerProps}
    >
      {children}
      {spot ? <Bubble id={id} label={label} shortcut={shortcut} spot={spot} /> : null}
    </span>
  );
}

function Bubble({
  id,
  label,
  shortcut,
  spot,
}: Readonly<{ id: string; label: string; shortcut: ReactNode; spot: Spot }>) {
  const s = useStyles(sDefinition);

  return (
    <Portal>
      <span
        id={id}
        role="tooltip"
        className={classes(s.tip)}
        style={{
          left: spot.left,
          top: spot.top,
          transform: spot.transform,
        }}
      >
        {label}
        {shortcut}
      </span>
    </Portal>
  );
}

export { TooltipBubble };
