import type { SheetHandle } from '#mobile/components/ui';
import {
  type ReactNode,
  type Ref,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useState,
} from 'react';
import { type FlatListProps, TextInput, type TextInputProps } from 'react-native';

interface DrawerProps {
  ref: Ref<Pick<SheetHandle, 'present' | 'dismiss'>>;
  children: ReactNode;
  onChange?: (index: number) => void;
  onDismiss?: () => void;
}

interface RowsProps<T> extends Omit<FlatListProps<T>, 'data' | 'renderItem'> {
  ref?: Ref<{ scrollToIndex(to: { index: number }): void; scrollToOffset(to: object): void }>;
  data: readonly T[];
  renderItem(row: { item: T; index: number }): ReactNode;
  keyExtractor(item: T, index: number): string;
  ListEmptyComponent?: never;
}

/** The row each drawer's list was scrolled to, oldest first; its top is 0. */
export const scrolledTo: number[] = [];

function Drawer({ ref, children, onChange, onDismiss }: Readonly<DrawerProps>) {
  const [open, setOpen] = useState(false);
  const risen = useEffectEvent(() => onChange?.(0));
  useEffect(() => {
    if (open) {
      risen();
    }
  }, [open]);
  useImperativeHandle(ref, () => ({
    present: () => setOpen(true),
    dismiss: () => {
      setOpen(false);
      onDismiss?.();
    },
  }));
  return open ? <section>{children}</section> : null;
}

function Rows<T>({
  ref,
  data,
  renderItem,
  keyExtractor,
  ListEmptyComponent,
}: Readonly<RowsProps<T>>) {
  useImperativeHandle(ref, () => ({
    scrollToIndex: ({ index }) => scrolledTo.push(index),
    scrollToOffset: () => scrolledTo.push(0),
  }));
  return (
    <ul>
      {data.length === 0 ? ListEmptyComponent : null}
      {data.map((item, index) => (
        <li key={keyExtractor(item, index)}>{renderItem({ item, index })}</li>
      ))}
    </ul>
  );
}

/** `@gorhom/bottom-sheet`, its drawers drawn in place once presented, every
 *  row of their lists included. */
export const drawerStub = {
  BottomSheetModal: Drawer,
  BottomSheetBackdrop: () => null,
  BottomSheetView: ({ children }: Readonly<{ children: ReactNode }>) => children,
  BottomSheetFlatList: Rows,
  BottomSheetTextInput: (props: Readonly<TextInputProps>) => <TextInput {...props} />,
};
