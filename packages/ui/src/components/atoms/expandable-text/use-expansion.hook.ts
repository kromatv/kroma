import { useEffect, useState } from 'react';
import type { LayoutChangeEvent, PressableProps } from 'react-native';
import { cuts, heightOf } from '#ui/components/atoms/text/text-ghost.component';
import { motion } from '#ui/core/tokens';
import { a11yState } from '#ui/lib/a11y/a11y';

export const GROW_MS = motion.duration.base;

interface Expansion {
  press: Pick<PressableProps, 'onPress' | 'accessibilityRole'>;
  clamped: boolean;
  offered: boolean;
  height: number | undefined;
  onShown: (event: LayoutChangeEvent) => void;
  onFull: (height: number) => void;
}

// Unclamped for the whole growth and until a collapse has finished, or the last lines vanish
// before the box reaches them.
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

function useOverflow({ clamped, expanded }: Readonly<{ clamped: boolean; expanded: boolean }>) {
  const [shown, setShown] = useState(0);
  const [full, setFull] = useState(0);
  return {
    clampable: cuts(shown, full),
    height: expanded ? full : shown,
    measured: shown > 0,
    onShown: (event: LayoutChangeEvent) => {
      if (clamped) {
        setShown(heightOf(event));
      }
    },
    onFull: setFull,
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
