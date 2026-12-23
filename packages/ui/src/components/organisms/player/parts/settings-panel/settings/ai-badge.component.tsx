import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { IconAi } from '#ui/components/organisms/player/parts/icons.component';
import { styles, useStyles } from '#ui/core';
import { useT } from '#ui/services/i18n';

const definition = styles({ label: { text: 'overline', color: 'aiLabel' } });

export function AiBadge() {
  const s = useStyles(definition);
  const t = useT();

  return (
    <Box row align="center" gap={4} shrink={0} radius="xs" px={6} py={2} bg="ai/18">
      <IconAi size={11} color="aiLabel" />
      <Text style={s.label}>{t('player.subAiBadge')}</Text>
    </Box>
  );
}
