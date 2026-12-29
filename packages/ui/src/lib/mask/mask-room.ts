import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import { edgesOf } from '#ui/lib/style/edge-sizes';

const ROOM = 24;
const SIZES = ['width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight'] as const;

interface MaskLayers {
  box?: ViewStyle;
  face: StyleProp<ViewStyle>;
}

interface MaskRoom {
  box: ViewStyle;
  room: ViewStyle;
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

/** The views of a mask: the box reaches further out on every side, and the room pads the face back in
 * by as much. The content stays where it was laid out, a child placed from its edges included, and
 * what it draws just outside of itself is not cut at the edge of the mask. */
export function maskRoom({ box = {}, face }: MaskLayers): MaskRoom {
  const margin = edgesOf(box, 'margin');
  return {
    box: {
      ...box,
      ...grownSizes(box),
      marginTop: margin.top - ROOM,
      marginBottom: margin.bottom - ROOM,
      marginStart: margin.start - ROOM,
      marginEnd: margin.end - ROOM,
    },
    room: { padding: ROOM, flexGrow: StyleSheet.flatten(face)?.flexGrow },
    face,
  };
}
