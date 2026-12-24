import { useEffect, useEffectEvent, useRef } from 'react';
import { Pressable, StyleSheet, type View } from 'react-native';

type TVView = View & { requestTVFocus?: () => void };

/** The full-screen view that holds the platform's focus for `<FocusRoot>`. It
 *  asks for that focus when it is drawn, and again each time its screen is shown
 *  after another one. */
export function KeyHost({ free }: Readonly<{ free: boolean }>) {
  const box = useRef<TVView>(null);
  const drawn = useRef(false);
  const takeBack = useEffectEvent(() => {
    if (free) {
      box.current?.requestTVFocus?.();
    }
  });
  useEffect(() => {
    if (drawn.current) {
      takeBack();
    }
    drawn.current = true;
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
