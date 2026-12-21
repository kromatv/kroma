import {
  BottomSheetFlatList,
  type BottomSheetFlatListMethods,
  BottomSheetModal,
  BottomSheetTextInput,
} from '@gorhom/bottom-sheet';
import {
  Box,
  Dialog,
  Modal,
  OverlayHost,
  type SurfaceWidth,
  useStyleScope,
  useThemeVersion,
  WindowZoom,
} from '@kromatv/ui/kit';
import { breakpoint } from '@kromatv/ui/tokens';
import {
  Children,
  isValidElement,
  type ReactNode,
  type Ref,
  use,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  FlatList,
  type FlatListProps,
  Platform,
  type StyleProp,
  TextInput,
  type TextInputProps,
  useWindowDimensions,
  type ViewStyle,
} from 'react-native';
import { spacing } from '#mobile/lib/theme';
import { SheetInDialog, sheetChrome } from './sheet';

/** Opens and closes a `<SheetModal>`, whichever way the window draws it.
 *  `dismiss` runs `then` once nothing of the sheet is left on screen, so
 *  `then` may open another one. */
export interface SheetHandle {
  present(): void;
  dismiss(then?: () => void): void;
}

type SheetKeyboard = 'interactive' | 'extend';

/** `title` names the sheet to assistive tech. `share` holds a sheet whose
 *  content scrolls at that share of the window's height; without it the sheet
 *  is as tall as its content, and a dialog always is, up to the window. With
 *  `keyboard="extend"` a dialog keeps its full height, so a list that filters
 *  as one types does not resize under the field. */
export interface SheetModalProps {
  ref?: Ref<SheetHandle>;
  title: string;
  share?: `${number}%`;
  width?: SurfaceWidth;
  keyboard?: SheetKeyboard;
  onPresent?(): void;
  onDismiss?(): void;
  children: ReactNode;
}

function useSheetsAsDialogs(): boolean {
  return useWindowDimensions().width >= breakpoint.md;
}

/** A sheet of choices: raised from the bottom edge on a phone, centered as a
 *  dialog on a wide window, where a sheet across the whole width reads as a
 *  phone stretched. */
export function SheetModal(props: Readonly<SheetModalProps>) {
  return useSheetsAsDialogs() ? <DialogSheet {...props} /> : <DrawerSheet {...props} />;
}

function keyboardProps(keyboard: SheetKeyboard | undefined) {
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

function DrawerSheet({
  ref,
  share,
  keyboard,
  onPresent,
  onDismiss,
  children,
}: Readonly<SheetModalProps>) {
  const scope = useStyleScope();
  useThemeVersion();
  return (
    <BottomSheetModal
      ref={useDrawerHandle(ref)}
      {...sheetChrome(scope)}
      {...snapProps(share)}
      onChange={onShown(onPresent)}
      onDismiss={onDismiss}
      {...keyboardProps(keyboard)}
    >
      {children}
    </BottomSheetModal>
  );
}

function useDialogHandle({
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
    if (Platform.OS !== 'ios') {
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

function DialogSheet({
  title,
  keyboard,
  width = 'sm',
  children,
  ...handle
}: Readonly<SheetModalProps>) {
  const { open, close, gone } = useDialogHandle(handle);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close} onDismiss={gone}>
      <WindowZoom>
        <SheetInDialog value>
          <OverlayHost>
            <Dialog.Root
              open
              onClose={close}
              title={title}
              titleHidden
              width={width}
              fullHeight={keyboard === 'extend'}
              pad={spacing.sm}
            >
              {dialogParts(children)}
            </Dialog.Root>
          </OverlayHost>
        </SheetInDialog>
      </WindowZoom>
    </Modal>
  );
}

interface SheetHeaderProps {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** What stays put above a sheet's scrolling content: its title, a search. */
export function SheetHeader({ style, children }: Readonly<SheetHeaderProps>) {
  return <Box style={style}>{children}</Box>;
}

function dialogParts(children: ReactNode): ReactNode {
  return Children.map(children, (child) =>
    isValidElement<SheetHeaderProps>(child) && child.type === SheetHeader ? (
      <Dialog.Header>
        <SheetHeader {...child.props} />
      </Dialog.Header>
    ) : (
      child
    ),
  );
}

type SheetFlatListProps<T> = FlatListProps<T> & { ref?: Ref<BottomSheetFlatListMethods> };

/** A sheet's list. The dialog's panel scrolls a wide window's list, so there
 *  it lays every row out and leaves `style`, the sheet's frame, behind. */
export function SheetFlatList<T>({ ref, style, ...list }: Readonly<SheetFlatListProps<T>>) {
  if (use(SheetInDialog)) {
    return <FlatList {...list} scrollEnabled={false} initialNumToRender={list.data?.length} />;
  }
  return <BottomSheetFlatList ref={ref} style={style} {...list} />;
}

/** A sheet's text field, which a bottom sheet lifts above the keyboard. */
export function SheetTextInput(props: Readonly<TextInputProps>) {
  return use(SheetInDialog) ? <TextInput {...props} /> : <BottomSheetTextInput {...props} />;
}
