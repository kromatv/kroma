import { useState } from 'react';

/** A pointer enter or leave as either door delivers it: react-native-web's
 *  synthetic event carries the type on `nativeEvent`, a DOM listener's on the
 *  event itself. */
export interface HoverEvent {
  readonly pointerType?: string;
  readonly nativeEvent?: { readonly pointerType?: string };
}

/** Whether the pointer behind this enter or leave can hover: a mouse, a
 *  trackpad or a pen, never a finger. */
export function canHover(event: HoverEvent | undefined): boolean {
  return (event?.nativeEvent?.pointerType ?? event?.pointerType) !== 'touch';
}

/**
 * Whether a mouse, a trackpad or a pen is over the element `hoverProps` goes
 * on. A finger never hovers: a tap reports an enter too, and iOS Safari takes a
 * tap that reveals a control for a hover and drops its click.
 */
export function useHover() {
  const [hovered, setHovered] = useState(false);
  return {
    hovered,
    hoverProps: {
      onPointerEnter: (event: HoverEvent) => {
        if (canHover(event)) {
          setHovered(true);
        }
      },
      onPointerLeave: (event: HoverEvent) => {
        if (canHover(event)) {
          setHovered(false);
        }
      },
    },
  };
}
