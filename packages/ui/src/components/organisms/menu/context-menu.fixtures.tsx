import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';

export function Area({ children }: Readonly<{ children: string }>) {
  return (
    <Box center w={288} h={162} radius="lg" style={s.dashed}>
      <Text variant="meta" color="textMuted">
        {children}
      </Text>
    </Box>
  );
}

const s = styles({
  dashed: { borderStyle: 'dashed', borderWidth: 1, border: 'borderStrong' },
});
