import { Box, ListRow, Row } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { ModuleIcon } from '#admin/features/modules/module-icon.component';

interface ModuleRowProps {
  icon: string | null | undefined;
  name: string;
  onOpen: () => void;
  action?: ReactNode;
  children: ReactNode;
}

/** One module of a list: a row that opens its page, and beside it the
 *  `action` it offers, a stop of its own. */
export function ModuleRow({ icon, name, onOpen, action, children }: Readonly<ModuleRowProps>) {
  return (
    <Row>
      <Box flex minW={0}>
        <ListRow.Root chevron={!action} onPress={onOpen}>
          <ListRow.Leading>
            <ModuleIcon src={icon} size={40} />
          </ListRow.Leading>
          <ListRow.Label>{name}</ListRow.Label>
          {children}
        </ListRow.Root>
      </Box>
      {action ? (
        <Box shrink={0} pe={12}>
          {action}
        </Box>
      ) : null}
    </Row>
  );
}
