import { useState } from 'react';
import type { Insets, LayoutChangeEvent } from 'react-native';
import { fingerReach, measuresReach } from '#ui/lib/input/touch-target';
import type { FocusableProps } from './focusable-types';

function sameReach(a: Insets | undefined, b: Insets | undefined): boolean {
  return a?.top === b?.top && a?.left === b?.left;
}

/** The hit slop that brings a control under a finger to 44 points, from the
 *  box it measures. A caller's own `hitSlop` wins, and a device no finger
 *  drives measures nothing. */
export function useFingerTarget(
  asked: FocusableProps['hitSlop'],
  onLayout: FocusableProps['onLayout'],
): Pick<FocusableProps, 'hitSlop' | 'onLayout'> {
  const [reach, setReach] = useState<Insets | undefined>(undefined);
  if (asked !== undefined || !measuresReach()) {
    return { hitSlop: asked, onLayout };
  }
  return {
    hitSlop: reach,
    onLayout: (event: LayoutChangeEvent) => {
      onLayout?.(event);
      const { width, height } = event.nativeEvent.layout;
      const next = fingerReach(width, height);
      setReach((prev) => (sameReach(prev, next) ? prev : next));
    },
  };
}
