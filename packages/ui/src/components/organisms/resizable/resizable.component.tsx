import { type ReactNode, useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import type { GroupOrientation } from '#ui/lib/parts/group-shape';
import { ResizableGroupContext, type ResizableGroupState } from './resizable-context';
import { type GroupLayoutProps, useGroupLayout } from './resizable-group.hook';
import { Handle } from './resizable-handle.component';
import { useMoves } from './resizable-moves.hook';
import { Panel } from './resizable-panel';
import { resizableParts } from './resizable-parts';
import { useGroupRoom } from './resizable-room.hook';

interface ResizableRootProps extends GroupLayoutProps {
  /** Which way the panels run. `horizontal` puts them side by side with
   *  upright seams between them. */
  orientation?: GroupOrientation;
  style?: StyleProp<ViewStyle>;
  /** `<Resizable.Panel>`s with `<Resizable.Handle>`s between them. A part has
   *  to be a DIRECT child to take its place; anything else is laid out as
   *  written and takes no part in the group. */
  children?: ReactNode;
}

function useGroup(props: ResizableRootProps) {
  const { orientation = 'horizontal', disabled = false, children } = props;
  const parts = useMemo(() => resizableParts(children), [children]);
  const { specs, nodes } = parts;
  const { room, measure } = useGroupRoom(parts, { orientation, openAt: props.defaultLayout });
  const { available, limits } = room;
  const { layout, commit } = useGroupLayout(props, `${orientation}:${specs.length}`, room);
  const { begin, drag, reset, resize } = useMoves({ layout, ...room }, commit);
  const state = useMemo<ResizableGroupState>(
    () => ({
      orientation,
      disabled,
      available,
      layout,
      limits,
      specs,
      begin,
      drag,
      reset,
      resize,
    }),
    [orientation, disabled, available, layout, limits, specs, begin, drag, reset, resize],
  );
  return { state, nodes, measure };
}

/**
 * A group of resizable panels.
 *
 * ```tsx
 * <Resizable.Root orientation="horizontal" autoSaveId="inspector">
 *   <Resizable.Panel defaultSize={25} minSize="200px">…</Resizable.Panel>
 *   <Resizable.Handle label="Resize the list" />
 *   <Resizable.Panel minSize="480px">…</Resizable.Panel>
 * </Resizable.Root>
 * ```
 */
function Root(props: Readonly<ResizableRootProps>) {
  const { state, nodes, measure } = useGroup(props);
  return (
    <ResizableGroupContext value={state}>
      <Box
        flex
        row={state.orientation === 'horizontal'}
        minW={0}
        minH={0}
        onLayout={measure}
        style={props.style}
      >
        {nodes}
      </Box>
    </ResizableGroupContext>
  );
}

/**
 * Panels a reader can re-proportion, and the seams they meet at.
 *
 * The seam is one D-pad stop as well as a pointer target: press it to take the
 * arrow keys, press it again (or hold it) to put its two panels back.
 */
const Resizable = { Root, Panel, Handle };

export type { ResizableRootProps };
export { Resizable };
