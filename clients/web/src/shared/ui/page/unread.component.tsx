import { StepFailure } from '@kromatv/admin';
import { apiErrorText } from '@kromatv/client';
import { useT } from '@kromatv/ui';

/** What stands in for a part of the page that could not be read: why, in the
 * server's words when it gave some. Nothing while `error` is null. */
export function Unread({ error }: Readonly<{ error: unknown }>) {
  const t = useT();
  return error === null ? null : (
    <StepFailure
      error={t('network.loadFailed')}
      detail={apiErrorText(error, t('error.serverBody'))}
    />
  );
}
