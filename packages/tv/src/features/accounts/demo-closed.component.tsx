import { useT } from '@kromatv/ui';
import { Box, Button, Text, useFocusNav } from '@kromatv/ui/kit';
import { useRootBack } from '#tv/shared/navigation/use-root-back.hook';
import { AuthScreen, GATE_MARK, KromaMark } from '#tv/shared/ui';

/** What the demo shows in place of the profile picker, when it could not sign its visitor in. */
export function DemoClosed({ onRetry }: Readonly<{ onRetry: () => void }>) {
  const t = useT();
  useFocusNav({ onBack: useRootBack() });

  return (
    <AuthScreen>
      <Box mb={28}>
        <KromaMark size={GATE_MARK} />
      </Box>
      <Text variant="titleTv" mb={12} textAlign="center">
        {t('demo.closed')}
      </Text>
      <Text variant="leadTv" mb={44} color="textDim" textAlign="center">
        {t('demo.closedHint')}
      </Text>
      <Button autoFocus icon="refresh" label={t('error.retry')} onPress={onRetry} />
    </AuthScreen>
  );
}
