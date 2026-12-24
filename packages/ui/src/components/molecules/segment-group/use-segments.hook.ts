import type { TextDirection } from '@kromatv/i18n';
import { useEffect, useRef, useState } from 'react';
import type { View } from 'react-native';
import { useDirection } from '#ui/lib/language/direction';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import type { Box2D } from './segment-group-context';
import { nextSegment, type SegmentOrder, tabStopOf } from './segment-order';

// react-native-web's host for a segment is the element itself, which focuses;
// React Native's own View type stops short of saying so.
type SegmentHost = View & { focus?: () => void };

type Steps = Readonly<Record<string, -1 | 1>>;

const ACROSS: Readonly<Record<TextDirection, Steps>> = {
  ltr: { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 },
  rtl: { ArrowLeft: 1, ArrowRight: -1, ArrowUp: -1, ArrowDown: 1 },
};

/** Where the selected segment was laid out, once it was. */
export function useThumbBox(value: string) {
  const boxes = useRef(new Map<string, Box2D>());
  const [thumb, setThumb] = useState<Box2D | null>(null);
  // Stable, not an effect event: it goes into the context, and a new closure
  // per render would re-render every segment whenever one of them moved.
  const report = useStableCallback((segment: string, box: Box2D) => {
    boxes.current.set(segment, box);
    if (segment === value) {
      setThumb(box);
    }
  });
  useEffect(() => {
    const at = boxes.current.get(value);
    if (at) {
      setThumb(at);
    }
  }, [value]);
  return { thumb, report };
}

interface SegmentKeys {
  segments: SegmentOrder;
  value: string;
  select: (next: string) => void;
}

/** WAI-ARIA's radio group on a physical keyboard: one Tab stop, and arrows that
 *  move the selection and the focus together. */
export function useSegmentKeys({ segments, value, select }: SegmentKeys) {
  const steps = ACROSS[useDirection()];
  const views = useRef(new Map<string, SegmentHost | null>());
  const mount = useStableCallback((segment: string, view: View | null) => {
    views.current.set(segment, view);
  });
  const onKeyDown = (event: { nativeEvent: { key: string } }) => {
    const delta = steps[event.nativeEvent.key];
    const next = delta && nextSegment(segments, value, delta);
    if (next !== undefined) {
      select(next);
      views.current.get(next)?.focus?.();
    }
  };
  return { mount, onKeyDown, tabStop: tabStopOf(segments, value) };
}
