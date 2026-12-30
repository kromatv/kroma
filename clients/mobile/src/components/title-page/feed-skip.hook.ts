import type { SeasonFeed } from '@kromatv/app';
import { useRef } from 'react';
import type { ScrollView } from 'react-native';

/** Takes a series page to its foot, past its episodes. The season that would follow stays away on
 *  that trip, and comes the next time the viewer reaches the end of the list. */
export function useFeedSkip(feed: SeasonFeed<unknown> | null) {
  const scroller = useRef<ScrollView>(null);
  const isPassing = useRef(false);
  const goesOn = feed !== null && !feed.isWhole;

  const onNearEnd = () => {
    if (!isPassing.current) {
      feed?.goOn();
    }
    isPassing.current = false;
  };
  const onSkip = () => {
    isPassing.current = goesOn;
    scroller.current?.scrollToEnd({ animated: true });
  };
  return { scroller, onSkip, onNearEnd: goesOn ? onNearEnd : undefined };
}
