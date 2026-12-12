import { Box, Row, Spacer, useBreakpoint } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { ToolbarRoomContext } from '#admin/toolbar-room';

interface ConsoleToolbarProps {
  search?: ReactNode;
  filters?: ReactNode;
  actions?: ReactNode;
}

function Grown({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Box grow={1} shrink={1} minW={0}>
      {children}
    </Box>
  );
}

function CompactToolbar({ search, filters, actions }: Readonly<ConsoleToolbarProps>) {
  const pushed = !search && Boolean(filters);
  return (
    <Row gap={8} align="center">
      {search ? <Grown>{search}</Grown> : null}
      {filters}
      {pushed ? <Spacer /> : null}
      {actions}
    </Row>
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

/** The controls over a console page's content. Where there is room the search
 *  shares a line with the actions, or with the filters when there are none,
 *  and the filters otherwise take the next; on a phone all
 *  of it keeps to ONE line: the search takes what is left, the filters fold
 *  into their button, and the actions keep to their glyphs beside a search. */
export function ConsoleToolbar(props: Readonly<ConsoleToolbarProps>) {
  if (useBreakpoint() !== 'base') {
    return <WideToolbar {...props} />;
  }
  return (
    <ToolbarRoomContext value={props.search ? 'tight' : 'roomy'}>
      <CompactToolbar {...props} />
    </ToolbarRoomContext>
  );
}
