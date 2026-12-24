import { HeaderShownContext } from 'expo-router/react-navigation';
import { type ReactNode, use } from 'react';
import { useSharedValue } from 'react-native-reanimated';
import { BarGround } from '#mobile/components/bar-ground.component';
import { useBarRoom } from '#mobile/lib/bar-room.hook';
import { ScrolledContext } from '#mobile/lib/scrolled-context';

const FULL_AFTER = 24;

export type UnderBarProps = Readonly<{ children: ReactNode }>;

/** A page of a stack that stands under the bar, and what blurs it behind the bar
 *  once its scroller, given `useUnderBar()`, has left its start. */
export function UnderBar({ children }: UnderBarProps) {
  const scrollY = useSharedValue(0);
  const { bar } = useBarRoom();
  return (
    <ScrolledContext value={scrollY}>
      {children}
      {use(HeaderShownContext) ? (
        <BarGround height={bar} fade={{ scrollY, after: FULL_AFTER }} />
      ) : null}
    </ScrolledContext>
  );
}
