import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { IconAi } from '#ui/components/organisms/player/parts/icons.component';
import { useT } from '#ui/services/i18n';
import { usePanelText } from './panel-text.hook';

export function AiBadge() {
  const text = usePanelText();
  const t = useT();

  return (
    <Box row align="center" gap={4} shrink={0} radius="xs" px={6} py={2} bg="ai/18">
      <IconAi size={11} color="aiLabel" />
      <Text style={text.badge}>{t('player.subAiBadge')}</Text>
    </Box>
  );
}
