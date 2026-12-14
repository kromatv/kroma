import { BreakpointScope, Box, Row, Spacer, useBreakpoint } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { ToolbarRoomContext } from '#admin/toolbar-room';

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

function LineToolbar({ search, filters, actions }: Readonly<ConsoleToolbarProps>) {
  const pushed = !search && Boolean(filters);
  const tight = useBreakpoint() === 'base' && Boolean(search);
  return (
    <ToolbarRoomContext value={tight ? 'tight' : 'roomy'}>
      <Row gap={{ base: 8, md: 12 }} align="center">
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
  return <LineToolbar {...props} />;
}

/** The controls over a console page's content. Where there is room the search
 *  shares a line with the actions, or with the filters when there are none,
 *  and the filters otherwise take the next; on a phone all
 *  of it keeps to ONE line: the search takes what is left, the filters fold
 *  into their button, and the actions keep to their glyphs beside a search.
 *  `oneLine` keeps to one line at every width, and everything on it then
 *  follows the toolbar's own width rather than the window's. */
export function ConsoleToolbar({ oneLine = false, ...props }: Readonly<ConsoleToolbarProps>) {
  if (!oneLine) {
    return <SteppedToolbar {...props} />;
  }
  return (
    <BreakpointScope>
      <LineToolbar {...props} />
    </BreakpointScope>
  );
}
