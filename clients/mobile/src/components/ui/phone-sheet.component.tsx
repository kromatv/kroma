import { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import { type Ref, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import { sheetChrome } from './sheet';
import { SheetWayOut } from './sheet-close.component';
import type { SheetHandle, SheetModalProps } from './sheet-props';

function keyboardProps(keyboard: SheetModalProps['keyboard']) {
  if (!keyboard) {
    return {};
  }
  return {
    keyboardBehavior: keyboard,
    keyboardBlurBehavior: 'restore',
    android_keyboardInputMode: 'adjustResize',
  } as const;
}

function snapProps(share: SheetModalProps['share']) {
  return share
    ? { snapPoints: [share], enableDynamicSizing: false }
    : { enableDynamicSizing: true };
}

function useShown({ onPresent, onDismiss }: Pick<SheetModalProps, 'onPresent' | 'onDismiss'>) {
  const [shown, setShown] = useState(false);
  const onChange = (index: number) => {
    if (index >= 0) {
      setShown(true);
      onPresent?.();
    }
  };
  const left = () => {
    setShown(false);
    onDismiss?.();
  };
  return { shown, onChange, left };
}

function useBackToClose({ shown, close }: { shown: boolean; close: () => void }) {
  useEffect(() => {
    if (!shown) {
      return undefined;
    }
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => back.remove();
  }, [shown, close]);
}

function useDrawerHandle(ref: Ref<SheetHandle> | undefined) {
  const sheet = useRef<BottomSheetModal>(null);
  useImperativeHandle(ref, () => ({
    present: () => sheet.current?.present(),
    dismiss: (then) => {
      sheet.current?.dismiss();
      then?.();
    },
  }));
  return sheet;
}

/** A sheet raised from the bottom edge of a phone, which slides back down. A
 *  press outside closes it too, and so does Android's Back. */
export function PhoneSheet({
  ref,
  share,
  keyboard,
  onPresent,
  onDismiss,
  children,
}: Readonly<SheetModalProps>) {
  const scope = useStyleScope();
  const sheet = useDrawerHandle(ref);
  const close = useCallback(() => sheet.current?.dismiss(), [sheet]);
  const { shown, onChange, left } = useShown({ onPresent, onDismiss });
  useBackToClose({ shown, close });
  useThemeVersion();
  return (
    <BottomSheetModal
      ref={sheet}
      {...sheetChrome(scope)}
      {...snapProps(share)}
      onChange={onChange}
      onDismiss={left}
      {...keyboardProps(keyboard)}
    >
      <SheetWayOut close={close} slides>
        {children}
      </SheetWayOut>
    </BottomSheetModal>
  );
}
