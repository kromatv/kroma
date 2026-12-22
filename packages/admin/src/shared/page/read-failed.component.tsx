import { apiErrorText } from '@kromatv/client';
import { useT } from '@kromatv/ui';
import { Callout } from '@kromatv/ui/kit';

/** Why a part of the console has nothing to show: the server's own words when
 *  it gave any. */
export function ReadFailed({ error }: Readonly<{ error: unknown }>) {
  const t = useT();
  return (
    <Callout.Root tone="danger" icon="wifi-off">
      <Callout.Title>{t('network.loadFailed')}</Callout.Title>
      <Callout.Detail>{apiErrorText(error, t('network.loadFailedHint'))}</Callout.Detail>
    </Callout.Root>
  );
}
