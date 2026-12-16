// One person: who they are, then every movie and show they are credited in.

import { PersonProfile } from '@kromatv/app';
import { personInvolvement, roleLabels } from '@kromatv/core';
import { Icon } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useWindowDimensions } from 'react-native';
import { type CardModel, movieCard, showCard } from '#mobile/components/cards';
import { PageHeader } from '#mobile/components/page-header.component';
import { PosterGrid } from '#mobile/components/poster-grid.component';
import { gridMetrics } from '#mobile/lib/poster-columns';
import { EmptyState, Loading, Screen } from '#mobile/components/ui';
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
  const { width } = useWindowDimensions();
  const { cardW } = gridMetrics(width);

  const credits = useQuery({ ...client.query.media.people(person), staleTime: 10 * 60_000 });
  // A separate query on purpose: the biography is a provider lookup and must
  // never hold up the filmography, which the library already knows.
  const profile = useQuery({ ...client.query.media.person(person), staleTime: 60 * 60_000 });

  if (credits.isPending) {
    return (
      <Screen padded={false}>
        <PageHeader title={person} />
        <Loading label={t('common.loading')} />
      </Screen>
    );
  }

  const results = credits.data?.results ?? [];
  const cards: CardModel[] = results.map((hit) =>
    hit.type === 'show' ? showCard(hit.show, client, cardW) : movieCard(hit.item, client, cardW),
  );

  // Roles come from the library's own credits (what this person did in THIS
  // catalogue); the portrait prefers the provider's, which is the larger source.
  const metas = results.map((hit) => (hit.type === 'show' ? hit.show.metadata : hit.item.metadata));
  const involvement = personInvolvement(metas, person);
  const detail = profile.data?.person ?? null;

  return (
    <Screen padded={false}>
      <PageHeader title={detail?.name ?? person} />
      <PosterGrid
        cards={cards}
        header={
          <PersonProfile
            name={detail?.name ?? person}
            detail={detail}
            portrait={detail?.profileUrl ?? involvement.profileUrl}
            roles={roleLabels(t, involvement)}
            titleCount={results.length}
          />
        }
        empty={
          <EmptyState
            icon={<Icon name="user-circle" size={34} thickness={1.8} color="textMuted" />}
            title={t('search.noResults')}
          />
        }
      />
    </Screen>
  );
}
