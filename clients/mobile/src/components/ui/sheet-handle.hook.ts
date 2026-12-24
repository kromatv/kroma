import { useImperativeHandle, useRef, useState } from 'react';
import { Platform } from 'react-native';
import type { SheetModalProps } from './sheet-props';

const TELLS_WHEN_GONE = Platform.OS === 'ios';

/** The state behind the handle of a sheet drawn in a window of its own. That
 *  window calls `gone` once it has left the screen, which is when `onDismiss`
 *  and what `dismiss` was given to run next do. Only iOS says when it has:
 *  elsewhere a sheet counts as gone as soon as it closes. */
export function useSheetHandle({
  ref,
  onPresent,
  onDismiss,
}: Readonly<Pick<SheetModalProps, 'ref' | 'onPresent' | 'onDismiss'>>) {
  const [open, setOpen] = useState(false);
  const after = useRef<(() => void) | undefined>(undefined);
  const gone = () => {
    const then = after.current;
    after.current = undefined;
    onDismiss?.();
    then?.();
  };
  const close = (then?: () => void) => {
    after.current = then;
    setOpen(false);
    if (!TELLS_WHEN_GONE) {
      gone();
    }
  };
  useImperativeHandle(ref, () => ({
    present: () => {
      setOpen(true);
      onPresent?.();
    },
    dismiss: (then) => (open ? close(then) : then?.()),
  }));
  return { open, close: () => close(), gone };
}
