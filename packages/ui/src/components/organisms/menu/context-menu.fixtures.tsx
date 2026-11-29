import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';

export function Area({ children }: Readonly<{ children: string }>) {
  const s = useStyles(sDefinition);
  return (
    <Box center w={288} h={162} radius="lg" style={s.dashed}>
      <Text variant="meta" color="textMuted">
        {children}
      </Text>
    </Box>
  );
}

const sDefinition = styles({
  dashed: { borderStyle: 'dashed', borderWidth: 1, border: 'borderStrong' },
});
