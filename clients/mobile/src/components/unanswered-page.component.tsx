import { PageHeader } from '#mobile/components/page-header.component';
import { ErrorView, Loading, Screen } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';

interface Lookup {
  isError: boolean;
  refetch: () => unknown;
}

/** A page whose lookup has not answered yet, or failed: a way back, then the
 *  wait, or what went wrong with a retry. `message` replaces the server's
 *  generic failure line. */
export function UnansweredPage({
  lookup,
  title,
  message,
}: Readonly<{ lookup: Lookup; title?: string; message?: string }>) {
  const t = useT();
  return (
    <Screen padded={false}>
      <PageHeader title={title} />
      {lookup.isError ? (
        <ErrorView
          message={message ?? t('error.serverBody')}
          retryLabel={t('error.retry')}
          onRetry={() => void lookup.refetch()}
        />
      ) : (
        <Loading label={t('common.loading')} />
      )}
    </Screen>
  );
}
