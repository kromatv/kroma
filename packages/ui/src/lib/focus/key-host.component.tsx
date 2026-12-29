import { useEffect, useEffectEvent, useRef } from 'react';
import { Pressable, StyleSheet, type View } from 'react-native';

type TVView = View & { requestTVFocus?: () => void };

/** The full-screen view that holds the platform's focus for `<FocusRoot>`. It
 *  asks for that focus each time its screen is shown, and once more on the next
 *  frame: Android runs what a view is asked before it shows the view, and a
 *  hidden view takes no focus. */
export function KeyHost({ free }: Readonly<{ free: boolean }>) {
  const box = useRef<TVView>(null);
  const takeBack = useEffectEvent(() => {
    if (free) {
      box.current?.requestTVFocus?.();
    }
  });
  useEffect(() => {
    takeBack();
    requestAnimationFrame(takeBack);
  }, []);
  return (
    <Pressable
      ref={box}
      focusable={free}
      hasTVPreferredFocus={free}
      style={StyleSheet.absoluteFill}
    />
  );
}
