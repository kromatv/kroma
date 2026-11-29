import { useStyles } from '#ui/core/styles';
import { fontSizes as textSizes } from '#ui/core/tokens';

import type { TextDirection } from '@kromatv/i18n';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { styles } from '#ui/core';
import { classes } from '#ui/lib/classed';
import { useDirection } from '#ui/lib/direction';
import { webWindow } from '#ui/lib/dom';
import { OVERLAY_Z } from '#ui/lib/overlay-z';
import { Portal } from '#ui/lib/portal.component';
import type { AnchorSide } from '#ui/lib/place-beside';
import type { TooltipProps } from './tooltip-props';

const SHOW_DELAY_MS = 300;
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
function TooltipBubble({ label, side = 'top', shortcut, children }: Readonly<TooltipProps>) {
  const s = useStyles(sDefinition);
  const direction = useDirection();

  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = () => {
    if (timer.current) {
      clearTimeout(timer.current);
    }
    timer.current = setTimeout(() => {
      const rect = box.current?.getBoundingClientRect();
      if (rect) {
        setSpot(spotBeside(rect, side, direction));
      }
    }, SHOW_DELAY_MS);
  };
  const hide = () => {
    if (timer.current) {
      clearTimeout(timer.current);
    }
    timer.current = null;
    setSpot(null);
  };

  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    },
    [],
  );

  const shown = spot !== null;
  useEffect(() => {
    if (!shown) {
      return undefined;
    }
    const settle = () => {
      const rect = box.current?.getBoundingClientRect();
      if (rect) {
        setSpot(spotBeside(rect, side, direction));
      }
    };
    const view = webWindow();
    if (!view) {
      return undefined;
    }
    view.addEventListener('resize', settle);
    view.addEventListener('scroll', settle, true);
    return () => {
      view.removeEventListener('resize', settle);
      view.removeEventListener('scroll', settle, true);
    };
  }, [shown, side, direction]);

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- the wrapper only watches hover/focus travelling through it; the child stays the interactive element.
    <span
      ref={box}
      className={classes(s.wrap)}
      data-hoverable="true"
      aria-describedby={spot ? id : undefined}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocusCapture={show}
      onBlurCapture={hide}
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
