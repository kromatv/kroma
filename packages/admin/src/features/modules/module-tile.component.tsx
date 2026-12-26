import { Box, Focusable, Row, styles, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { ModuleIcon } from '#admin/features/modules/module-icon.component';

interface ModuleTileProps {
  icon: string | null | undefined;
  name: string;
  line?: string | null;
  onOpen: () => void;
  action?: ReactNode;
  children?: ReactNode;
}

/** One module of the store: its picture, its name and the one `line` that says
 *  what it is for, which open its page, and beside them the `action` it
 *  offers, a stop of its own. */
export function ModuleTile({
  icon,
  name,
  line,
  onOpen,
  action,
  children,
}: Readonly<ModuleTileProps>) {
  return (
    <Row gap={12} align="center">
      <Focusable label={name} onPress={onOpen} style={s.face}>
        <ModuleIcon src={icon} size={60} radius="lg" />
        <Box flex minW={0} gap={2}>
          <Text variant="label" lines={2}>
            {name}
          </Text>
          {line ? (
            <Text variant="meta" color="textMuted" lines={2}>
              {line}
            </Text>
          ) : null}
          {children}
        </Box>
      </Focusable>
      {action ? <Box shrink={0}>{action}</Box> : null}
    </Row>
  );
}

const s = styles({
  face: {
    row: true,
    flex: true,
    minW: 0,
    align: 'center',
    gap: 14,
    p: 8,
    m: -8,
    radius: 'xl',
    ':hover': { bg: 'tint/4' },
    ':press': { bg: 'tint/8' },
  },
});
