import { CARD_MS } from '#ui/components/organisms/player/lib/panel-slide.hook';
import { useEasedValue } from '#ui/lib/motion/eased-value.hook';

/** The settings panel's entrance and exit: on screen when `shown`, `width`
 * pixels off its edge and transparent when not. Driven by Animated with the
 * native driver; the result belongs on an `Animated.View`. */
export function usePanelTravel(shown: boolean, width: number) {
  const slide = useEasedValue(shown ? 0 : 1, CARD_MS, 1);
  return {
    opacity: slide.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
    transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, width] }) }],
  };
}
