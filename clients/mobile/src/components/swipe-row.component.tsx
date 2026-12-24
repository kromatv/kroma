import { styles } from '@kromatv/ui/kit';
import { type ReactNode, useRef } from 'react';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';

interface SwipeRowProps {
  /** What a swipe uncovers at the row's end, handed the way to put the row
   *  back before it acts. */
  renderActions: (close: () => void) => ReactNode;
  children: ReactNode;
}

function Following({
  swiped,
  children,
}: Readonly<{ swiped: SharedValue<number>; children: ReactNode }>) {
  const place = useAnimatedStyle(() => ({
    transform: [{ translateX: `${(1 - Math.min(swiped.value, 1)) * 100}%` }],
  }));
  return <Animated.View style={[s.actions, place]}>{children}</Animated.View>;
}

/** A row that slides toward its start under a finger, its actions right behind
 *  it: a row needs no ground of its own to hide them. A swipe is a shortcut:
 *  whatever it offers must be reachable without it. */
export function SwipeRow({ renderActions, children }: Readonly<SwipeRowProps>) {
  const swipe = useRef<SwipeableMethods>(null);
  return (
    <ReanimatedSwipeable
      ref={swipe}
      overshootRight={false}
      friction={1.6}
      rightThreshold={36}
      renderRightActions={(swiped) => (
        <Following swiped={swiped}>{renderActions(() => swipe.current?.close())}</Following>
      )}
    >
      {children}
    </ReanimatedSwipeable>
  );
}

const s = styles({ actions: { row: true } });
