import { useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { Menu } from './menu.component';

export function Area({ children }: Readonly<{ children: string }>) {
  return (
    <Box center w={288} h={162} radius="lg" style={s.dashed}>
      <Text variant="meta" color="textMuted">
        {children}
      </Text>
    </Box>
  );
}

export function TitleActions() {
  const [seen, setSeen] = useState(false);
  return (
    <Menu.List>
      <Menu.Item icon={seen ? 'eye-off' : 'eye'} onSelect={() => setSeen(!seen)}>
        {seen ? 'Mark as unwatched' : 'Mark as watched'}
      </Menu.Item>
      <Menu.Item icon="flag" onSelect={() => {}}>
        Report a problem
      </Menu.Item>
    </Menu.List>
  );
}

const s = styles({
  dashed: { borderStyle: 'dashed', borderWidth: 1, border: 'borderStrong' },
});
