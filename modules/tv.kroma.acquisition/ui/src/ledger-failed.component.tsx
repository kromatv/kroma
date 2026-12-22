import { apiErrorText } from '@kromatv/client';
import { useT } from '@kromatv/module-sdk';
import { Callout } from '@kromatv/ui/kit';

/** What stands in for a title's catalogue, or the episodes of one season, that
 *  could not be read. It gives a reason only when the server sent one. */
export function LedgerFailed({ error }: Readonly<{ error: unknown }>) {
  const t = useT();
  const reason = apiErrorText(error, '');
  return (
    <Callout.Root tone="danger">
      <Callout.Title>{t('requests.ledgerFailed')}</Callout.Title>
      {reason ? <Callout.Detail>{reason}</Callout.Detail> : null}
    </Callout.Root>
  );
}
