import { type FocusHandle, type FocusRegion, useLineKeys } from '@kromatv/ui/kit';
import { type ComponentProps, type RefObject, useEffect, useRef, useState } from 'react';
import type { HeroSlide } from '#tv/features/catalog/home/hero-slides';
import { type HeroPager, useHeroPager } from '#tv/features/catalog/home/use-hero-pager.hook';

type HeroButton = 'primary' | 'secondary';
type OnKey = NonNullable<ComponentProps<typeof FocusRegion>['onKey']>;

export interface HeroKeys {
  index: number;
  /** Whether the focus is on one of the buttons. */
  held: boolean;
  primary: RefObject<FocusHandle | null>;
  onKey: OnKey;
  /** Shows the entry at a place, for a pointer that turned the hero. */
  turnTo: (index: number) => void;
  clip: HeroPager['clip'];
  holds: (button: HeroButton) => { onFocus: () => void; onBlur: () => void };
}

function useFocusOnFirst({ index, held }: { index: number; held: boolean }) {
  const primary = useRef<FocusHandle>(null);
  const shownBefore = useRef(index);
  useEffect(() => {
    if (shownBefore.current !== index && held) {
      primary.current?.focus();
    }
    shownBefore.current = index;
  }, [index, held]);
  return primary;
}

/** Which entry the hero shows, and what the remote does on its buttons: Left on
 * the first and Right on the last page through the entries, and the focus goes
 * to the first button of the entry it lands on. */
export function useHeroKeys(slides: readonly HeroSlide[]): HeroKeys {
  const { back, ahead } = useLineKeys();
  const [focused, setFocused] = useState<HeroButton | null>(null);
  const held = focused !== null;
  const { index, page, turnTo, touch, clip } = useHeroPager({ count: slides.length, held });
  const primary = useFocusOnFirst({ index, held });

  const last: HeroButton = slides[index]?.entry.type === 'movie' ? 'secondary' : 'primary';
  const pages = [
    { key: back, from: 'primary', by: -1 },
    { key: ahead, from: last, by: 1 },
  ] as const;

  const onKey: OnKey = (direction) => {
    touch();
    const to = pages.find(({ key, from }) => key === direction && from === focused);
    if (!to || slides.length < 2) {
      return false;
    }
    page(to.by);
    return true;
  };
  const holds: HeroKeys['holds'] = (button) => ({
    onFocus: () => setFocused(button),
    onBlur: () => setFocused((at) => (at === button ? null : at)),
  });

  return { index, held, primary, onKey, turnTo, clip, holds };
}
