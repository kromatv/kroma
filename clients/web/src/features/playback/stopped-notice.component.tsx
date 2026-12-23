import { useT } from '@kromatv/ui';
import { Box, Button, backdropBlur, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';

const definition = styles({ frost: backdropBlur(4) });

/** Why an administrator stopped the film, over the stage, with the way out. */
export function StoppedNotice({
  message,
  onClose,
}: Readonly<{ message: string; onClose: () => void }>) {
  const t = useT();
  const s = useStyles(definition);
  return (
    <Box fill z={80} center gap={20} px={32} bg="black/85" style={s.frost}>
      <Icon name="player-stop-filled" size={52} color="danger" />
      <Text variant="body" color="white/80" maxW={460} textAlign="center">
        {message}
      </Text>
      <Button
        variant="primary"
        size="sm"
        icon="chevron-left"
        label={t('player.back')}
        onPress={onClose}
      />
    </Box>
  );
}
