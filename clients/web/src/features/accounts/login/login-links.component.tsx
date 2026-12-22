import { useT } from '@kromatv/ui';
import { Box, Button } from '@kromatv/ui/kit';

function UsePassword({ busy, onPress }: Readonly<{ busy: boolean; onPress: () => void }>) {
  const t = useT();
  return (
    <Button
      variant="ghost"
      size="sm"
      label={t('auth.usePassword')}
      onPress={onPress}
      disabled={busy}
    />
  );
}

interface LoginLinksProps {
  typing: boolean;
  canGoBack: boolean;
  busy: boolean;
  onType: () => void;
  onBack: () => void;
}

/** The quiet links under the form: open the password fields on a server that
 * hides them, and go back to the profiles. */
export function LoginLinks(props: Readonly<LoginLinksProps>) {
  const { typing, canGoBack, busy, onType, onBack } = props;
  const t = useT();
  if (typing && !canGoBack) {
    return null;
  }
  return (
    <Box align="center" gap={4}>
      {typing ? null : <UsePassword busy={busy} onPress={onType} />}
      {canGoBack ? (
        <Button
          variant="ghost"
          size="sm"
          icon="chevron-left"
          label={t('common.back')}
          onPress={onBack}
        />
      ) : null}
    </Box>
  );
}
