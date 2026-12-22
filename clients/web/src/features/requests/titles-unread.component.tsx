import { StepFailure } from '@kromatv/admin';
import { apiErrorText } from '@kromatv/client';
import { useT } from '@kromatv/ui';
import { Box } from '@kromatv/ui/kit';

/** Why a list of titles could not be read, in the server's words when it gave some. */
export function TitlesUnread({ error }: Readonly<{ error: unknown }>) {
  const t = useT();
  return (
    <Box mt={32}>
      <StepFailure
        error={t('network.loadFailed')}
        detail={apiErrorText(error, t('error.serverBody'))}
      />
    </Box>
  );
}
