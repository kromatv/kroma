import { useEffect, useState } from 'react';
import { Keyboard, type KeyboardEvent, useWindowDimensions } from 'react-native';

const SHOWN = ['keyboardWillShow', 'keyboardDidShow'] as const;
const HIDDEN = ['keyboardWillHide', 'keyboardDidHide'] as const;

/** How far, in px, a keyboard whose top edge is at `keyboardTop` reaches up
 *  into a window `windowHeight` tall. A keyboard reporting no position (iOS
 *  with cross-fade transitions on) reaches nothing. */
export function keyboardOverlap(keyboardTop: number, windowHeight: number): number {
  return keyboardTop > 0 ? Math.max(0, windowHeight - keyboardTop) : 0;
}

/** How far, in px, the on-screen keyboard covers the bottom of the window,
 *  0 while none is shown. iOS reports the keyboard as it starts to move and
 *  Android once it has, so the value changes on both; a browser reports
 *  nothing and stays at 0. */
export function useKeyboardInset(): number {
  const { height } = useWindowDimensions();
  const [keyboardTop, setKeyboardTop] = useState(0);
  useEffect(() => {
    const show = (event: KeyboardEvent) => setKeyboardTop(event.endCoordinates.screenY);
    const hide = () => setKeyboardTop(0);
    const subscriptions = [
      ...SHOWN.map((name) => Keyboard.addListener(name, show)),
      ...HIDDEN.map((name) => Keyboard.addListener(name, hide)),
    ];
    return () => {
      for (const subscription of subscriptions) {
        subscription.remove();
      }
    };
  }, []);
  return keyboardOverlap(keyboardTop, height);
}
