import { sharedStyle, style, useStyleScope } from '#ui/core';
// <SegmentGroup>: one selected option among a few. A radiogroup to assistive
// tech: each segment is a radio carrying `checked`, and on a physical keyboard
// the arrow keys move the selection the way a native radio group does.

import type { TextDirection } from '@kromatv/i18n';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  ScrollView,
  type StyleProp,
  type View,
  type ViewStyle,
} from 'react-native';
import { Box } from '#ui/components/atoms/box';

import type { Radius } from '#ui/core/tokens/layout';
import { useDirection } from '#ui/lib/language/direction';
import { CONTROL, type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { MEASURED_ORIGIN } from '#ui/lib/motion/measured-origin';
import { partsOf } from '#ui/lib/parts/parts';
import { RingScope } from '#ui/lib/focus-ring/ring-scope.component';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import {
  type Box2D,
  Context,
  GROUP_PAD,
  type SegmentGroupContext,
  segmentRadius,
} from './segment-group-context';
import { Hint, Item, Label } from './segment-group-item';

// react-native-web's host for a segment is the element itself, which focuses;
// React Native's own View type stops short of saying so.
type SegmentHost = View & { focus?: () => void };

type Steps = Readonly<Record<string, -1 | 1>>;

const ACROSS: Readonly<Record<TextDirection, Steps>> = {
  ltr: { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 },
  rtl: { ArrowLeft: 1, ArrowRight: -1, ArrowUp: -1, ArrowDown: 1 },
};

interface RootProps<T extends string> {
  value: T;
  onValueChange: (next: T) => void;
  /** Accessible name of the group: what the segments are segments OF. */
  label?: string;
  /** The control shell's size; see <TextField>. */
  size?: ControlSize;
  /** Fill the width, every segment an equal share, instead of hugging its
   *  labels. For a control that names the MODE of the screen under it rather
   *  than a value in a form: a pill floating mid-page reads as unanchored, and
   *  a full-width bar reads as the thing the page is currently showing. */
  stretch?: boolean;
  /** The group's segments. Only a DIRECT <SegmentGroup.Item> child joins the
   *  arrow-key order, so an Item is never wrapped. */
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

function Root<T extends string>({
  value,
  onValueChange,
  label,
  size,
  stretch = false,
  children,
  style: placement,
}: Readonly<RootProps<T>>) {
  const scope = useStyleScope();
  const steps = ACROSS[useDirection()];

  const entryDefaults = useEntryDefaults();
  const shell = size ?? entryDefaults.size;
  const metrics = CONTROL[shell];
  // JSX order, not measured geometry: geometry arrives a frame later and the
  // arrows have to work on the first render. Read off the direct children the
  // way a container declares to its parts, never through an effect a segment
  // has to run - an effect's cleanup re-fires on every re-render and would
  // forget what was measured.
  const order: string[] = [];
  const off = new Set<string>();
  for (const { props: item } of partsOf(children, Item)) {
    order.push(item.value);
    if (item.disabled) {
      off.add(item.value);
    }
  }
  const boxes = useRef(new Map<string, Box2D>());
  const views = useRef(new Map<string, SegmentHost | null>());
  const [thumb, setThumb] = useState<Box2D | null>(null);

  // Stable, not an effect event: it goes into the context, and React hands back
  // a new closure from `useEffectEvent` on every render, which re-rendered every
  // segment whenever one of them moved.
  const report = useStableCallback((option: string, box: Box2D) => {
    boxes.current.set(option, box);
    if (option === value) {
      setThumb(box);
    }
  });

  const mount = useStableCallback((option: string, view: View | null) => {
    views.current.set(option, view);
  });

  const select = (next: string) => onValueChange(next as T);

  useEffect(() => {
    const at = boxes.current.get(value);
    if (at) {
      setThumb(at);
    }
  }, [value]);

  // WAI-ARIA's radio group: the arrows move the selection AND the focus, so the
  // reader is never left on the segment they just moved off.
  const move = useEffectEvent((delta: -1 | 1) => {
    const at = order.indexOf(value);
    if (at === -1) {
      return;
    }
    for (let step = 1; step <= order.length; step += 1) {
      const key = order[(((at + delta * step) % order.length) + order.length) % order.length];
      if (key === undefined || key === value) {
        return;
      }
      if (off.has(key)) {
        continue;
      }
      onValueChange(key as T);
      views.current.get(key)?.focus?.();
      return;
    }
  });

  const tabStop = order.includes(value) ? value : order.find((key) => !off.has(key));

  // Left to the React Compiler, which memoises this on the inputs it actually
  // reads.
  const ctx: SegmentGroupContext = {
    value,
    select,
    size: shell,
    stretch,
    report,
    tabStop,
    mount,
  };

  const group = (
    <Box
      row
      self={stretch ? 'stretch' : 'flex-start'}
      gap={GROUP_PAD}
      p={GROUP_PAD}
      radius={metrics.radius}
      border="borderStrong"
      bg="surface2"
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      // A physical keyboard moves the selection with the arrows, the way a
      // native radio group does; the D-pad already walks the FocusRegion.
      onKeyDown={(event) => {
        const step = steps[event.nativeEvent.key];
        if (step !== undefined) {
          move(step);
        }
      }}
      style={placement}
    >
      <Thumb at={thumb} radius={segmentRadius(shell, scope)} />
      {children}
    </Box>
  );
  return (
    <Context value={ctx}>
      <RingScope placement="inside">
        {stretch ? (
          <FocusRegion>{group}</FocusRegion>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={SCROLLER}>
            <FocusRegion>{group}</FocusRegion>
          </ScrollView>
        )}
      </RingScope>
    </Context>
  );
}

// One layer behind every segment, which is why a segment paints no fill.
function Thumb({ at, radius }: Readonly<{ at: Box2D | null; radius: Radius }>) {
  const scope = useStyleScope();

  const [x] = useState(() => new Animated.Value(0));
  const [width] = useState(() => new Animated.Value(0));
  const placed = useRef(false);
  useEffect(() => {
    if (!at) {
      return;
    }
    if (!placed.current) {
      placed.current = true;
      x.setValue(at.x);
      width.setValue(at.width);
      return;
    }
    const settle = { duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: false };
    Animated.parallel([
      Animated.timing(x, { toValue: at.x, ...settle }),
      Animated.timing(width, { toValue: at.width, ...settle }),
    ]).start();
  }, [at, x, width]);
  if (!at) {
    return null;
  }
  return (
    <Animated.View
      style={[
        THUMB,
        MEASURED_ORIGIN,
        sharedStyle(`segment:thumb:${radius}`, { radius }, scope),
        { transform: [{ translateX: x }], width },
      ]}
    />
  );
}

const THUMB = style({
  position: 'absolute',
  top: GROUP_PAD,
  bottom: GROUP_PAD,
  pointerEvents: 'none',
  bg: 'accentSoft',
});

const SCROLLER = style({ grow: 0, shrink: 1, maxW: '100%' });

const SegmentGroup = { Root, Item, Label, Hint };

export type { RootProps as SegmentGroupRootProps };
export { SegmentGroup };
