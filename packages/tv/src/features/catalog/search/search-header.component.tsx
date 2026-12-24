import { useT } from '@kromatv/ui';
import { BackButton, Box, Text } from '@kromatv/ui/kit';
import { useNav } from '#tv/shared/navigation/router';
import { KromaMark, WallClock } from '#tv/shared/ui';

/** The line over the search. Its Back is for a pointer: the remote has a key. */
export function SearchHeader() {
  const t = useT();
  const { canGoBack, back } = useNav();
  return (
    <Box row align="center" gap={14} mb={28}>
      {canGoBack ? <BackButton onPress={back} label={t('common.back')} /> : null}
      <KromaMark size={28} />
      <Box flex />
      <Text variant="labelTv" color="textDim">
        {t('search.backHint')}
      </Text>
      <WallClock />
    </Box>
  );
}
