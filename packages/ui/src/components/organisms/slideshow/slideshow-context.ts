import type { Animated } from 'react-native';
import { partContext } from '#ui/lib/parts/part-context';
import type { Slide } from './slides';

interface SlideshowState {
  at: Animated.Value;
  slides: readonly Slide[];
  place: number;
  width: number;
  /** Pictures come over one another. They fade in place where a page-wide mask costs too much. */
  wipes: boolean;
  still: boolean;
}

export const [SlideshowContext, useSlideshow] = partContext<SlideshowState>('Slideshow.Root');

export const [SlideContext, useSlide] = partContext<Slide>('Slideshow.Words');
