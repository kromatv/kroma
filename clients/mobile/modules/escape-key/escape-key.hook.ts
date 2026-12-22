import { type NativeModule, requireOptionalNativeModule } from 'expo';
import { useEffect, useEffectEvent } from 'react';

type EscapeEvents = { onPress: () => void };

declare class EscapeKeyNativeModule extends NativeModule<EscapeEvents> {}

const native = requireOptionalNativeModule<EscapeKeyNativeModule>('EscapeKey');

/** Calls `onEscape` each time Escape goes down on a hardware keyboard, which
 *  iOS hands to no React Native view. Does nothing on a build without the
 *  native half. */
export function useKeyboardEscape(onEscape: () => void): void {
  const escape = useEffectEvent(onEscape);
  useEffect(() => {
    const subscription = native?.addListener('onPress', () => escape());
    return () => subscription?.remove();
  }, []);
}
