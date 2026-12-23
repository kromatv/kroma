import { type ViewStyle } from 'react-native';
import { RING_ROOM } from '#ui/core/tokens';
import { edgesOf, pxOf } from '#ui/lib/style/edge-sizes';

interface Scroller {
  box?: ViewStyle;
  content?: ViewStyle;
  horizontal: boolean;
}

interface ScrollerRoom {
  box: ViewStyle;
  content: ViewStyle;
}

const outward = (margin: ViewStyle['margin']) => pxOf(margin) - RING_ROOM;

/**
 * A scroll view clips at its own edges, and the ring of a focused control stands
 * outside the control - so a control flush with an edge loses that side of its
 * ring (the leftmost poster of a results grid, every time). The scroller reaches
 * RING_ROOM further out and its content is padded back in by the same amount:
 * the content lands exactly where it did, with room around it for a ring.
 *
 * A row reaches out on all four sides: its first tile IS flush with the start
 * edge, and nothing of the app's sits beside a row for the extra reach to show
 * through. A page only reaches out sideways - above and below it is the screen's
 * own chrome, and a hole in the clip there would show the scrolled-off rows
 * through it (see organisms/virtual/clip). A page's first row gets its room from
 * the top padding of its content instead.
 */
function ringRoom({ box = {}, content = {}, horizontal }: Scroller): ScrollerRoom {
  const padding = edgesOf(content, 'padding');
  const sideways = {
    box: { ...box, marginStart: outward(box.marginStart), marginEnd: outward(box.marginEnd) },
    content: {
      ...content,
      paddingStart: padding.start + RING_ROOM,
      paddingEnd: padding.end + RING_ROOM,
    },
  };
  if (!horizontal) {
    return sideways;
  }
  return {
    box: {
      ...sideways.box,
      marginTop: outward(box.marginTop),
      marginBottom: outward(box.marginBottom),
    },
    content: {
      ...sideways.content,
      paddingTop: padding.top + RING_ROOM,
      paddingBottom: padding.bottom + RING_ROOM,
    },
  };
}

export { ringRoom };
