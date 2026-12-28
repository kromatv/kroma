import { type ReactNode, useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { CONTROL, type ControlSize } from '#ui/lib/field/field-shell';
import { useRowSize } from './list-group.component';
import { ListRowContext } from './list-row-context';
import { Middle } from './list-row-parts.component';
import { listRowVariants } from './list-row-variants';
import { useRowContent } from './use-row-content.hook';

const NO_HEAD = { icon: undefined, tone: 'neutral' } as const;

interface ListLineProps {
  /** As on <ListRow.Root>. */
  size?: ControlSize;
  /** The row's parts, sorted as <ListRow.Root> sorts them. */
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** A row of a <ListRow.Group> that is no control and holds its own: a setting
 *  beside its switch, an account beside its buttons. It has the size and the
 *  words of a <ListRow.Root> and is announced by nothing but what it holds. It
 *  takes no press: one on its empty room goes to what is under it. */
function ListLine({ size: asked, children, style }: Readonly<ListLineProps>) {
  const size = useRowSize(asked);
  const metrics = CONTROL[size];
  const { leading, content, trailing } = useRowContent(children, NO_HEAD, size);
  const slots = listRowVariants({ size, standalone: false, lead: leading !== null });
  const ctx = useMemo(() => ({ size, metrics, slots }), [size, metrics, slots]);
  return (
    <ListRowContext value={ctx}>
      <Box style={[slots.root, style]} pointerEvents="box-none">
        {leading}
        <Middle content={content} trailing={trailing} gap={metrics.gap} pointerEvents="box-none" />
      </Box>
    </ListRowContext>
  );
}

export type { ListLineProps };
export { ListLine };
