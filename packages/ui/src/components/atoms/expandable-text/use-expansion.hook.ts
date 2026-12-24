import { useEffect, useState } from 'react';
import type { LayoutChangeEvent, PressableProps } from 'react-native';
import { motion } from '#ui/core/tokens';
import { a11yState } from '#ui/lib/a11y/a11y';

export const GROW_MS = motion.duration.base;

interface Expansion {
  /** What the paragraph answers to: a button only where there is more to show. */
  press: Pick<PressableProps, 'onPress' | 'accessibilityRole'>;
  /** Whether the text is held to its few lines right now. */
  clamped: boolean;
  /** Whether the rest is offered: there is more, and it is not on screen. */
  offered: boolean;
  /** What the box glides to; `undefined` sizes it to its content. */
  height: number | undefined;
  onShown: (event: LayoutChangeEvent) => void;
  onFull: (event: LayoutChangeEvent) => void;
}

const heightOf = (event: LayoutChangeEvent) => event.nativeEvent.layout.height;

// The text is unclamped for the whole growth, there is nothing to reveal
// otherwise, and stays that way until a collapse has finished shrinking, or the
// last lines would vanish before the box reached them.
function useClosing() {
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (!closing) {
      return undefined;
    }
    const closed = setTimeout(() => setClosing(false), GROW_MS);
    return () => clearTimeout(closed);
  }, [closing]);
  return [closing, setClosing] as const;
}

// A clamped <Text> reports its clamped geometry, so overflow is measured
// against a hidden, unclamped ghost by height (`onLayout`), since
// react-native-web never fires `onTextLayout`. Overflow is a ghost taller than
// the clamped copy, with a pixel of slack for sub-pixel line metrics.
function useOverflow({ clamped, expanded }: Readonly<{ clamped: boolean; expanded: boolean }>) {
  const [shown, setShown] = useState(0);
  const [full, setFull] = useState(0);
  return {
    clampable: full > shown + 1,
    height: expanded ? full : shown,
    measured: shown > 0,
    onShown: (event: LayoutChangeEvent) => {
      if (clamped) {
        setShown(heightOf(event));
      }
    },
    onFull: (event: LayoutChangeEvent) => setFull(heightOf(event)),
  };
}

/** Opens a text cut to its lines. The two measurements are also the from and to
 *  of the growth. */
export function useExpansion({ animate }: Readonly<{ animate: boolean }>): Expansion {
  const [expanded, setExpanded] = useState(false);
  const [closing, setClosing] = useClosing();
  const clamped = !expanded && !closing;
  const { clampable, measured, height, onShown, onFull } = useOverflow({ clamped, expanded });
  const glides = animate && clampable && measured;

  const toggle = () => {
    setClosing(expanded && animate);
    setExpanded(!expanded);
  };

  return {
    press: clampable
      ? { onPress: toggle, accessibilityRole: 'button', ...a11yState({ expanded }) }
      : {},
    clamped,
    offered: clampable && !expanded,
    height: glides ? height : undefined,
    onShown,
    onFull,
  };
}
