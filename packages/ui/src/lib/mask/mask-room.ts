import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import { edgesOf } from '#ui/lib/style/edge-sizes';

const ROOM = 24;
const SIZES = ['width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight'] as const;

interface MaskLayers {
  box?: ViewStyle;
  face: StyleProp<ViewStyle>;
}

function grownSizes(box: ViewStyle): ViewStyle {
  const grown: ViewStyle = {};
  for (const key of SIZES) {
    const size = box[key];
    if (typeof size === 'number') {
      grown[key] = size + ROOM * 2;
    }
  }
  return grown;
}

/** The two views of a mask, the box reaching further out on every side and the face
 * padded back in by as much: the content stays where it was laid out, and what it draws
 * just outside of itself is not cut at the edge of the mask. */
export function maskRoom({ box = {}, face }: MaskLayers): { box: ViewStyle; face: ViewStyle } {
  const margin = edgesOf(box, 'margin');
  const laidOut: ViewStyle = { ...StyleSheet.flatten(face) };
  const padding = edgesOf(laidOut, 'padding');
  return {
    box: {
      ...box,
      ...grownSizes(box),
      marginTop: margin.top - ROOM,
      marginBottom: margin.bottom - ROOM,
      marginStart: margin.start - ROOM,
      marginEnd: margin.end - ROOM,
    },
    face: {
      ...laidOut,
      paddingTop: padding.top + ROOM,
      paddingBottom: padding.bottom + ROOM,
      paddingStart: padding.start + ROOM,
      paddingEnd: padding.end + ROOM,
    },
  };
}
