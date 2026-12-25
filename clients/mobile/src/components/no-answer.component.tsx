import { Button, EmptyState } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { ErrorView, Loading } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { type Lookup, noAnswerOf } from '#mobile/lib/offline/answer';
import { useRecheckServer, useServerReachable } from '#mobile/lib/offline/offline';

function Unkept({ onRetry }: Readonly<{ onRetry: () => void }>) {
  const t = useT();
  const router = useRouter();
  return (
    <EmptyState.Root layout="fill" icon="cloud-off">
      <EmptyState.Title>{t('offline.unkeptTitle')}</EmptyState.Title>
      <EmptyState.Hint>{t('offline.unkeptHint')}</EmptyState.Hint>
      <EmptyState.Actions>
        <Button
          variant="glass"
          icon="download"
          label={t('offline.downloads')}
          onPress={() => router.push('/downloads')}
        />
        <Button variant="ghost" icon="refresh" label={t('error.retry')} onPress={onRetry} />
      </EmptyState.Actions>
    </EmptyState.Root>
  );
}

/** What a screen shows while one of `lookups` has no answer: the wait, what
 *  went wrong with a retry, or, with the server out of reach and nothing kept
 *  on the phone for it, a way to the downloads and a retry. `message` replaces
 *  the server's generic failure line. */
export function NoAnswer({
  lookups,
  message,
}: Readonly<{ lookups: readonly Lookup[]; message?: string }>) {
  const t = useT();
  const recheck = useRecheckServer();
  const reason = noAnswerOf(lookups, { reachable: useServerReachable() });
  const retry = () => {
    recheck();
    for (const lookup of lookups) {
      void lookup.refetch();
    }
  };
  if (reason === 'unkept') {
    return <Unkept onRetry={retry} />;
  }
  if (reason === 'waiting') {
    return <Loading label={t('common.loading')} />;
  }
  return (
    <ErrorView
      message={message ?? t('error.serverBody')}
      retryLabel={t('error.retry')}
      onRetry={retry}
    />
  );
}
