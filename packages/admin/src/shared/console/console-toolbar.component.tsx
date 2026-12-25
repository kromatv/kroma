import { BreakpointScope, Box, Row, Spacer, useBreakpoint, styles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { ToolbarRoomContext } from '#admin/shared/console/toolbar-room';

interface ConsoleToolbarProps {
  search?: ReactNode;
  filters?: ReactNode;
  actions?: ReactNode;
  oneLine?: boolean;
}

function Grown({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Box grow={1} shrink={1} minW={0}>
      {children}
    </Box>
  );
}

const s = styles({ bar: { gap: 8, align: 'center', '@md': { gap: 12 } } });

function SharedLine({ search, filters, actions }: Readonly<ConsoleToolbarProps>) {
  const pushed = !search && Boolean(filters);
  const tight = useBreakpoint() === 'base' && Boolean(search);
  return (
    <ToolbarRoomContext value={tight ? 'tight' : 'roomy'}>
      <Row style={s.bar}>
        {search ? <Grown>{search}</Grown> : null}
        {filters}
        {pushed ? <Spacer /> : null}
        {actions}
      </Row>
    </ToolbarRoomContext>
  );
}

function WideToolbar({ search, filters, actions }: Readonly<ConsoleToolbarProps>) {
  if (!actions && !search) {
    return filters;
  }
  if (!actions) {
    return (
      <Row wrap gap={12} align="center">
        {search}
        {filters}
      </Row>
    );
  }
  return (
    <Box gap={14}>
      <Row gap={12} align="center">
        {search ? <Grown>{search}</Grown> : <Spacer />}
        <Row gap={12} align="center" shrink={0}>
          {actions}
        </Row>
      </Row>
      {filters}
    </Box>
  );
}

function SteppedToolbar(props: Readonly<ConsoleToolbarProps>) {
  if (useBreakpoint() !== 'base') {
    return <WideToolbar {...props} />;
  }
  return <SharedLine {...props} />;
}

/** The controls over a console page's content. Where there is room the search
 *  shares a line with the actions, or with the filters when there are none,
 *  and the filters otherwise take the next. On a phone the filters fold into
 *  their button and the actions keep to their glyphs beside the search, all on
 *  one line. `oneLine` keeps to one line at every width, and everything on it
 *  then follows the toolbar's own width rather than the window's. */
export function ConsoleToolbar({ oneLine = false, ...props }: Readonly<ConsoleToolbarProps>) {
  if (!oneLine) {
    return <SteppedToolbar {...props} />;
  }
  return (
    <BreakpointScope>
      <SharedLine {...props} />
    </BreakpointScope>
  );
}
