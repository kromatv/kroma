import { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import { type Ref, useCallback, useImperativeHandle, useRef } from 'react';
import { sheetChrome } from './sheet';
import { SheetCloseContext } from './sheet-close.component';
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

function onShown(onPresent: SheetModalProps['onPresent']) {
  return (index: number) => {
    if (index >= 0) {
      onPresent?.();
    }
  };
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

/** A sheet raised from the bottom edge of a phone. */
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
  useThemeVersion();
  return (
    <BottomSheetModal
      ref={sheet}
      {...sheetChrome(scope)}
      {...snapProps(share)}
      onChange={onShown(onPresent)}
      onDismiss={onDismiss}
      {...keyboardProps(keyboard)}
    >
      <SheetCloseContext value={close}>{children}</SheetCloseContext>
    </BottomSheetModal>
  );
}
