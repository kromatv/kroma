import type { ReactElement, RefObject } from 'react';
import type { View, ViewStyle } from 'react-native';
import type { ScrollAxis } from '#ui/lib/scroll/use-scroll-extent.hook';

/** Where a strip is drawn inside its scroller. */
export interface Strip {
  offset: number;
  /** A hand moves it: it follows with no transition. */
  still: boolean;
}

export interface StripScrollerProps {
  axis: ScrollAxis;
  /** How far the strip has travelled from its start, in px. */
  offset: number;
  /** The furthest it travels, in px. */
  reach: number;
  /** The view a wheel turns over. */
  surface: RefObject<View | null>;
  /** The padding the clip around the strip spends. */
  inset: ViewStyle;
  /** A wheel, a trackpad or a finger took the strip there: answer with the same `offset`. */
  onTravel: (offset: number) => void;
  children: (strip: Strip) => ReactElement;
}

export const held = (offset: number, reach: number) => Math.min(reach, Math.max(0, offset));
