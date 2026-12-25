import type { TextDirection } from '@kromatv/i18n';
import { useStyleScope } from '#ui/core/style-context';
import type { StyleScope } from '#ui/core/style-scope';

import type { ReactNode, Ref } from 'react';
import { type StyleProp, View, type ViewProps, type ViewStyle } from 'react-native';
import { type BoxStyleProps, splitShorthand, styles, useBreakpointStep } from '#ui/core';
import { sharedBoxStyle } from '#ui/lib/style/box-style';
import { followsGroup } from '#ui/lib/style/coat-of';
import { useGroupCoats } from '#ui/lib/style/group-coats.hook';
import { directionStyle, inDirection } from '#ui/lib/language/direction';
import { Slot, slotted } from '#ui/lib/parts/slot.component';
import { type HostPlace, useHostPlace } from '#ui/lib/host/host-place.hook';
import { HOLDS_REF, isStaticHost, StaticView, staticView } from '#ui/lib/host/static-view';

interface BoxProps extends BoxStyleProps, Omit<ViewProps, 'style'> {
  children?: ReactNode;
  /** Render onto the one child instead of adding a <View>: the box's layout and
   *  style merge under the child's own (see lib/slot). For a wrapper whose only
   *  job is what its child could carry itself. */
  asChild?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Forwarded to the underlying host view. React 19 takes `ref` as a plain
   *  prop, so no forwardRef wrapper is needed; it is declared explicitly because
   *  ViewProps does not carry it. */
  ref?: Ref<View>;
  /** Browser targets only: becomes `data-*` on the host element. Declared here
   *  because only react-native-web's own `ViewProps` carries it. */
  dataSet?: Record<string, string | number | undefined>;
  /** Lays the box and everything in it out one way whatever the language, for
   *  what reads the same in every script: transport controls, a seek bar. */
  dir?: TextDirection;
}

// A style, never the prop of the same name: react-native-web deprecated the
// prop form, and every target has read it off the style since RN 0.71.
const HIT = styles({
  auto: { pointerEvents: 'auto' },
  none: { pointerEvents: 'none' },
  'box-none': { pointerEvents: 'box-none' },
  'box-only': { pointerEvents: 'box-only' },
});

/** The layout primitive: a React Native <View> that takes the design's vocabulary
 *  directly, so a screen reads as layout instead of as a StyleSheet lookup table.
 *  `style` always wins, for the genuinely one-off cases. */
function Box({ children, asChild, style, ref, pointerEvents, ...props }: Readonly<BoxProps>) {
  const scope = useStyleScope();
  const place = useHostPlace();

  const split = splitShorthand(props);
  const host = hostOf({ asChild, held: ref != null, rest: split.rest, place });
  const Host = HOSTS[host];
  const tail = [pointerEvents ? HIT[pointerEvents] : null, directionStyle(props.dir), style];
  // A box that follows the design width or the control around is a different
  // component, not a branch: a hook here would tax every box in the app with a
  // subscription it never reads.
  if (split.breakpoints !== 0 || followsGroup(style)) {
    return inDirection(
      props.dir,
      <LiveBox host={Host} split={split} style={tail} ref={ref}>
        {children}
      </LiveBox>,
    );
  }
  const hostStyle = [layoutOf(split, 0, scope), ...tail];
  if (host === 'static' && ref == null) {
    return staticView({ ...split.rest, style: hostStyle, children }, place);
  }
  if (host === 'slot' && ref == null) {
    return inDirection(props.dir, slotted(children, { ...split.rest, style: hostStyle }));
  }
  return inDirection(
    props.dir,
    <Host {...split.rest} ref={ref} style={hostStyle}>
      {children}
    </Host>,
  );
}

type Split = ReturnType<typeof splitShorthand>;

interface HostNeeds {
  asChild?: boolean;
  /** Whether a ref reads the box. */
  held: boolean;
  rest: Split['rest'];
  place: HostPlace;
}

const HOSTS = { slot: Slot, static: StaticView, view: View };

function hostOf({ asChild, held, rest, place }: HostNeeds): keyof typeof HOSTS {
  if (asChild) {
    return 'slot';
  }
  return (!held || HOLDS_REF) && isStaticHost(rest, place) ? 'static' : 'view';
}

interface LiveBoxProps {
  host: (typeof HOSTS)[keyof typeof HOSTS];
  split: Split;
  style: readonly StyleProp<ViewStyle>[];
  ref?: Ref<View>;
  children?: ReactNode;
}

function LiveBox({ host: Host, split, style, ref, children }: Readonly<LiveBoxProps>) {
  const scope = useStyleScope();
  const step = useBreakpointStep(split.breakpoints);
  const coats = useGroupCoats(style);
  return (
    <Host {...split.rest} ref={ref} style={[layoutOf(split, step, scope), ...style, coats]}>
      {children}
    </Host>
  );
}

/** Horizontal <Box>. Sugar for the single most common case, and it reads better
 * at a call site than `row` buried among a dozen other props. */
function Row(props: Readonly<BoxProps>) {
  return <Box row align="center" {...props} />;
}

/** Vertical <Box>. React Native already stacks in a column, so this exists for
 * symmetry with <Row> and to make intent explicit at the call site. */
function Column(props: Readonly<BoxProps>) {
  return <Box {...props} />;
}

/** Pushes whatever follows it to the far end of a <Row>. */
function Spacer() {
  return <View style={s.spacer} />;
}

const s = styles({ spacer: { flex: true } });

// Anything the vocabulary does not name is a real View prop and is forwarded
// untouched (onLayout, pointerEvents, testID, accessibility...). The resolved
// half becomes one style object shared by identity between every box asking for
// the same thing (see `sharedBoxStyle`), keyed on the split's canonical key
// rather than on the finished style, since the key is thrown away on a hit. The
// step joins that key only for a box that states a value per breakpoint, so a
// flat one still mints the single entry it always has.
function layoutOf(split: Split, step: number, scope: StyleScope): ViewStyle | null {
  if (!split.key) {
    return null;
  }
  const key = split.breakpoints === 0 ? split.key : `${step}|${split.key}`;
  return sharedBoxStyle(key, split.shorthand, scope);
}

export type { BoxProps };
export { Box, Column, Row, Spacer };
