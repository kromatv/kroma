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
  styles,
  useStyleScope,
  useStyles,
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
import { SheetFrameContext, sheetChrome } from './sheet';
import { useSheetHandle } from './sheet-handle.hook';
import type { SheetHandle, SheetModalProps } from './sheet-props';
import { SystemSheet } from './system-sheet.component';

function useSheetsAsDialogs(): boolean {
  return useWindowDimensions().width >= breakpoint.md;
}

const PhoneSheet = Platform.OS === 'ios' ? SystemSheet : DrawerSheet;

/** A sheet of choices: raised from the bottom edge on a phone, by the system
 *  itself on an iPhone, and centered as a dialog on a wide window, where a
 *  sheet across the whole width reads as a phone stretched. */
export function SheetModal(props: Readonly<SheetModalProps>) {
  return useSheetsAsDialogs() ? <DialogSheet {...props} /> : <PhoneSheet {...props} />;
}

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

function DialogSheet({
  title,
  keyboard,
  width = 'sm',
  children,
  ...handle
}: Readonly<SheetModalProps>) {
  const { open, close, gone } = useSheetHandle(handle);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close} onDismiss={gone}>
      <WindowZoom>
        <SheetFrameContext value="dialog">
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
        </SheetFrameContext>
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
  const s = useStyles(sDefinition);
  const frame = use(SheetFrameContext);
  return <Box style={[style, frame === 'system' && s.underGrabber]}>{children}</Box>;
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
  const frame = use(SheetFrameContext);
  if (frame === 'dialog') {
    return <FlatList {...list} scrollEnabled={false} initialNumToRender={list.data?.length} />;
  }
  const List = frame === 'system' ? FlatList : BottomSheetFlatList;
  return <List ref={ref} style={style} {...list} />;
}

/** A sheet's text field, which a bottom sheet lifts above the keyboard. */
export function SheetTextInput(props: Readonly<TextInputProps>) {
  const Field = use(SheetFrameContext) === 'drawer' ? BottomSheetTextInput : TextInput;
  return <Field {...props} />;
}

const sDefinition = styles({ underGrabber: { pt: spacing.lg } });
