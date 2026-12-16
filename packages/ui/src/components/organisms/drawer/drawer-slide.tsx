import { type StyleScope, sharedStyle, styles, useStyleScope } from '#ui/core';

// The sheet's entrance and exit: a CSS transition on the browser, an animated
// transform on native, and the mounted/shown pair that keeps the panel in the
// tree long enough for the exit to play.

import { type ReactNode, useEffect, useState } from 'react';

import { useStyles } from '#ui/core/styles';
import { motion } from '#ui/core/tokens';
import { useDirection } from '#ui/lib/language/direction';
import { ease } from '#ui/lib/motion/ease';
import { GlideView } from '#ui/lib/motion/glide-view.component';

const SLIDE_MS = motion.duration.slow;

type DrawerSide = 'start' | 'end' | 'top' | 'bottom';

const isVertical = (side: DrawerSide) => side === 'top' || side === 'bottom';

/** Where the slide is between mounted and shown: `mounted` keeps the panel in
 *  the tree for the exit, `shown` drives the transform, one frame late on enter
 *  so the transition has an off-screen start to play from. */
function useSlide(open: boolean): { mounted: boolean; shown: boolean } {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  if (open && !mounted) {
    setMounted(true);
  }
  if (!open && shown) {
    setShown(false);
  }
  useEffect(() => {
    if (open) {
      return undefined;
    }
    const out = setTimeout(() => setMounted(false), SLIDE_MS);
    return () => clearTimeout(out);
  }, [open]);
  // Two frames after the panel mounts, not one: React may commit the mount in
  // the same frame the first callback runs in, and a panel that is first
  // painted where it ends has no off-screen start for the transition to play
  // from. The second frame is on the far side of that paint.
  useEffect(() => {
    if (!open || !mounted) {
      return undefined;
    }
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setShown(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [open, mounted]);
  return { mounted, shown };
}

interface SlidePanelProps {
  shown: boolean;
  side: DrawerSide;
  distance: number;
  inset: number;
  children: ReactNode;
}

function SlidePanel({ shown, side, distance, inset, children }: Readonly<SlidePanelProps>) {
  const scope = useStyleScope();

  const s = useStyles(sDefinition);
  const away = (distance + 2 * inset) * 1.05 * awaySign(side, useDirection());
  const holder = [s[HOLDER[side]], inset ? frame(inset, scope) : null];
  const offset = shown ? 0 : away;
  return (
    <GlideView
      x={isVertical(side) ? 0 : offset}
      y={isVertical(side) ? offset : 0}
      ms={SLIDE_MS}
      easing={ease.out}
      style={holder}
    >
      {children}
    </GlideView>
  );
}

const AWAY: Record<DrawerSide, number> = { end: 1, start: -1, bottom: 1, top: -1 };

function awaySign(side: DrawerSide, direction: 'ltr' | 'rtl'): number {
  return isVertical(side) || direction === 'ltr' ? AWAY[side] : -AWAY[side];
}

const HOLDER = {
  end: 'holderEnd',
  start: 'holderStart',
  top: 'holderTop',
  bottom: 'holderBottom',
} as const satisfies Record<DrawerSide, string>;

const moveDefinition = styles({
  fade: {
    transitionProperty: 'opacity',
    transitionDuration: `${SLIDE_MS}ms`,
    transitionTimingFunction: ease.out.css,
  },
});

const FADE = moveDefinition.fade;

const frame = (inset: number, scope: StyleScope) =>
  sharedStyle(`drawer:frame:${inset}`, { padding: inset, pointerEvents: 'box-none' }, scope);

const sDefinition = styles({
  holderEnd: { absolute: true, top: 0, bottom: 0, end: 0, maxW: '100%' },
  holderStart: { absolute: true, top: 0, bottom: 0, start: 0, maxW: '100%' },
  holderTop: { absolute: true, top: 0, start: 0, end: 0, maxH: '100%' },
  holderBottom: { absolute: true, bottom: 0, start: 0, end: 0, maxH: '100%' },
});

export type { DrawerSide };
export { FADE, isVertical, SLIDE_MS, SlidePanel, useSlide };
