// One person: who they are, then every movie and show they are credited in.

import { useQuery } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { PageHeader } from '#mobile/components/page-header.component';
import { PersonFilmography } from '#mobile/components/person-filmography.component';
import { ErrorView, Loading, Screen } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { routeParam } from '#mobile/lib/nav';
import { useClient } from '#mobile/lib/session';

export default function PersonRoute() {
  const name = routeParam(useLocalSearchParams<{ name?: string }>().name);
  return name ? <PersonPage name={name} /> : <Redirect href="/" />;
}

function PersonPage({ name }: Readonly<{ name: string }>) {
  const person = decodeURIComponent(name);
  const t = useT();
  const client = useClient();

  const credits = useQuery({ ...client.query.media.people(person), staleTime: 10 * 60_000 });
  // A separate query on purpose: the biography is a provider lookup and must
  // never hold up the filmography, which the library already knows.
  const profile = useQuery({ ...client.query.media.person(person), staleTime: 60 * 60_000 });

  if (credits.isSuccess) {
    return (
      <PersonFilmography
        person={person}
        titles={credits.data.results}
        detail={profile.data?.person ?? null}
      />
    );
  }
  return (
    <Screen padded={false}>
      <PageHeader title={person} />
      {credits.isError ? (
        <ErrorView
          message={t('error.serverBody')}
          retryLabel={t('error.retry')}
          onRetry={() => void credits.refetch()}
        />
      ) : (
        <Loading label={t('common.loading')} />
      )}
    </Screen>
  );
}
