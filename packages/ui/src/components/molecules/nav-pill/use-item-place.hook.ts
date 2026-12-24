import { useEffect, useEffectEvent, useId, useRef } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { type LensRect, useNavPill } from './nav-pill-context';

interface PlacedItem {
  label: string;
  active: boolean;
  disabled: boolean | undefined;
  onPress: () => void;
}

/** Where an item sits in the capsule, told to the two registers it joins: the
 *  lens's while it is active, and the slide's while it is not disabled, since an
 *  unenrolled item is invisible to the hit-test and a slide cannot select it. */
export function useItemPlace({ label, active, disabled, onPress }: PlacedItem) {
  const { claim, release, enrol, withdraw } = useNavPill('Item');
  const id = useId();
  const rect = useRef<LensRect | null>(null);

  const onLayout = (event: LayoutChangeEvent) => {
    const { x, y, width, height } = event.nativeEvent.layout;
    rect.current = { x, y, width, height };
    if (active) {
      claim(id, rect.current);
    }
  };
  useEffect(() => {
    if (!active) {
      release(id);
    } else if (rect.current) {
      claim(id, rect.current);
    }
  }, [active, claim, release, id]);

  // An effect event, so the slide never fires a stale closure.
  const select = useEffectEvent(() => onPress());
  useEffect(() => {
    if (disabled) {
      return undefined;
    }
    enrol(id, { label, rect: () => rect.current, select });
    return () => withdraw(id);
  }, [enrol, withdraw, id, label, disabled]);

  return { id, onLayout };
}
