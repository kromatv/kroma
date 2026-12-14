import { act } from '@testing-library/react';
import { Dimensions, Keyboard, type KeyboardEvent } from 'react-native';
import { vi } from 'vitest';

type Listener = (event: KeyboardEvent) => void;

const PHONE = { width: 390, height: 844, scale: 3, fontScale: 1 };

const addListener = Keyboard.addListener.bind(Keyboard);

/** Puts the test in a phone's 390 x 844 window and keeps the keyboard
 *  listeners the code under test adds, by event name, for `fireKeyboard`. */
export function listenToKeyboard(): Map<string, Listener> {
  vi.spyOn(Dimensions, 'get').mockReturnValue(PHONE);
  const listeners = new Map<string, Listener>();
  vi.spyOn(Keyboard, 'addListener').mockImplementation((name, listener: Listener) => {
    listeners.set(name, listener);
    const subscription = addListener(name, listener);
    subscription.remove = () => listeners.delete(name);
    return subscription;
  });
  return listeners;
}

/** Fires `name` with a keyboard whose top edge sits `screenY` px down the
 *  screen, as the platform would. */
export function fireKeyboard(
  listeners: ReadonlyMap<string, Listener>,
  name: string,
  screenY: number,
): void {
  const event: KeyboardEvent = {
    duration: 0,
    easing: 'keyboard',
    endCoordinates: { screenX: 0, screenY, width: PHONE.width, height: PHONE.height - screenY },
  };
  act(() => {
    listeners.get(name)?.(event);
  });
}
