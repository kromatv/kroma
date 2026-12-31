import { useRef } from 'react';
import { Pressable, StyleSheet, type View } from 'react-native';
import { ARROW } from '#ui/lib/pointer/cursor';
import { KEEPS_FOCUS } from '#ui/lib/pointer/keeps-focus';
import { useInsideFocusScope } from '#ui/lib/focus/focus-presence';
import { WEB } from '#ui/lib/platform';
import { TV_HAS_POINTER } from '#ui/lib/press/control-platform';

/**
 * The press-anywhere-out-there way out of an overlay, for the surface to place
 * behind its panel.
 *
 * Drawn wherever a finger or a pointer can press beside the panel: a browser, a
 * computer's own app, and a phone, where iOS has no Back. Not on a television
 * with no pointer, where Back/Menu is the way out and an extra Pressable is one
 * more thing for the D-pad to land on. Out of a screen reader's way: the panel carries a close
 * button of its own. Draws nothing without `onPress`.
 */
function DismissBackdrop({ onPress }: Readonly<{ onPress?: () => void }>) {
  const remote = useInsideFocusScope();
  const backdrop = useRef<View>(null);
  if (!onPress || (remote && !WEB && !TV_HAS_POINTER)) {
    return null;
  }
  return (
    <Pressable
      {...KEEPS_FOCUS}
      ref={backdrop}
      aria-hidden
      onPress={onPress}
      // react-native-web's Pressable ignores `focusable`, and <Modal>'s focus trap takes the first
      // node inside it: a TV browser's OK would close the dialog instead of choosing the ringed
      // row.
      tabIndex={-1}
      onFocus={() => (backdrop.current as unknown as HTMLElement | null)?.blur()}
      // A click outside dismisses, but a hand would invite a press on the whole page.
      style={[StyleSheet.absoluteFill, ARROW]}
    />
  );
}

export { DismissBackdrop };
