import { type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';
import type { AnchorRect } from '#ui/lib/popup/anchor';
import { measureAnchor } from '#ui/lib/popup/anchored-panel';
import type { Ease } from './ease';
import { type Flight, flightOver, LANDED } from './flight';
import { GlideView } from './glide-view.component';
import { usePainted } from './painted.hook';

const APPEAR_MS = 120;

interface FlightViewProps {
  /** The box it leaves and goes back to, as it stood in the window. Null for none, undefined
   *  until it is measured. */
  source: AnchorRect | null | undefined;
  /** Whether it stands in its own place, or over its source. */
  landed: boolean;
  /** The width it is laid out at, in px. */
  width: number;
  ms: number;
  easing: Ease;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

function useAway(
  home: RefObject<View | null>,
  source: AnchorRect | null | undefined,
  width: number,
) {
  const [away, setAway] = useState<Flight | null>(null);
  useLayoutEffect(() => {
    if (!source) {
      return undefined;
    }
    let live = true;
    measureAnchor(home, (rect) => {
      if (live) {
        setAway(flightOver(source, rect, width));
      }
    });
    return () => {
      live = false;
    };
  }, [home, source, width]);
  return source === null ? LANDED : away;
}

/** A box that comes out of another one on the screen, grows into its own place, and goes back.
 *  Nothing is laid out again on the way: it is drawn once, at its own size. */
export function FlightView(props: Readonly<FlightViewProps>) {
  const { source, landed, width, ms, easing, style, children } = props;
  const home = useRef<View>(null);
  const away = useAway(home, source, width);
  const placed = usePainted({ ready: away !== null });
  const flown = landed && placed;

  return (
    <View ref={home} style={[{ width }, style]}>
      <GlideView {...(flown ? LANDED : (away ?? LANDED))} ms={ms} easing={easing} still={!placed}>
        <GlideView
          opacity={flown ? 1 : 0}
          ms={APPEAR_MS}
          delay={landed ? 0 : ms - APPEAR_MS}
          easing={easing}
        >
          {children}
        </GlideView>
      </GlideView>
    </View>
  );
}

export type { FlightViewProps };
