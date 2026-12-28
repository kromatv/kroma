import {
  BottomSheetFlatList,
  type BottomSheetFlatListMethods,
  BottomSheetScrollView,
  BottomSheetTextInput,
} from '@gorhom/bottom-sheet';
import { Box, Dialog, Modal, OverlayHost, styles, WindowZoom } from '@kromatv/ui/kit';
import { breakpoint } from '@kromatv/ui/tokens';
import { Children, isValidElement, type ReactNode, type Ref, use } from 'react';
import {
  FlatList,
  type FlatListProps,
  ScrollView,
  type StyleProp,
  TextInput,
  type TextInputProps,
  useWindowDimensions,
  type ViewStyle,
} from 'react-native';
import { spacing } from '#mobile/lib/theme';
import { PhoneSheet } from './phone-sheet.component';
import { SheetFrameContext } from './sheet';
import { SheetCloseContext } from './sheet-close.component';
import { useSheetHandle } from './sheet-handle.hook';
import type { SheetModalProps } from './sheet-props';

function useSheetsAsDialogs(): boolean {
  return useWindowDimensions().width >= breakpoint.md;
}

/** A sheet of choices: raised from the bottom edge on a phone, by the system
 *  itself on an iPhone, and centered as a dialog on a wide window, where a
 *  sheet across the whole width reads as a phone stretched. */
export function SheetModal(props: Readonly<SheetModalProps>) {
  return useSheetsAsDialogs() ? <DialogSheet {...props} /> : <PhoneSheet {...props} />;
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
              <SheetCloseContext value={close}>{dialogParts(children)}</SheetCloseContext>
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
  const onSystemSheet = frame === 'system';
  const List = onSystemSheet ? FlatList : BottomSheetFlatList;
  return (
    <List ref={ref} style={style} automaticallyAdjustKeyboardInsets={onSystemSheet} {...list} />
  );
}

interface SheetScrollProps {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** What scrolls in a sheet and is no list. `style` is the content's own. */
export function SheetScroll({ style, children }: Readonly<SheetScrollProps>) {
  const frame = use(SheetFrameContext);
  if (frame === 'dialog') {
    return <Box style={style}>{children}</Box>;
  }
  const Scroller = frame === 'system' ? ScrollView : BottomSheetScrollView;
  return <Scroller contentContainerStyle={style}>{children}</Scroller>;
}

/** A sheet's text field, which a bottom sheet lifts above the keyboard. */
export function SheetTextInput(props: Readonly<TextInputProps>) {
  const Field = use(SheetFrameContext) === 'drawer' ? BottomSheetTextInput : TextInput;
  return <Field {...props} />;
}

const s = styles({ underGrabber: { pt: spacing.lg } });
