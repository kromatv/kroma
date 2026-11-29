import type { ReactNode } from 'react';
import { Avatar } from '#ui/components/atoms/avatar';
import { Box } from '#ui/components/atoms/box';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';

const TEAM = ['Colin Nguyen', 'Lee Robinson', 'Evan Reyes'];

export function Dashed({ children }: Readonly<{ children: ReactNode }>) {
  const s = useStyles(sDefinition);
  return (
    <Box radius="xl" px={24} style={s.dashed}>
      {children}
    </Box>
  );
}

export function Team() {
  const s = useStyles(sDefinition);
  return (
    <Box row>
      {TEAM.map((name, at) => (
        <Box key={name} ms={at === 0 ? 0 : -8} radius="circle" style={s.ring}>
          <Avatar name={name} size={48} circle />
        </Box>
      ))}
    </Box>
  );
}

const sDefinition = styles({
  dashed: { borderStyle: 'dashed', borderWidth: 1, border: 'borderStrong' },
  ring: { borderWidth: 2, border: 'bg' },
});
