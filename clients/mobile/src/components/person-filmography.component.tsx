import { PersonProfile } from '@kromatv/app';
import type { KromaClient } from '@kromatv/client';
import type { PersonDetail, SearchHit } from '@kromatv/client/media';
import { personInvolvement, roleLabels } from '@kromatv/core';
import { Icon } from '@kromatv/ui/kit';
import { useWindowDimensions } from 'react-native';
import { movieCard, showCard } from '#mobile/components/cards';
import { PageHeader } from '#mobile/components/page-header.component';
import { PosterGrid } from '#mobile/components/poster-grid.component';
import { EmptyState, Screen } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { gridMetrics } from '#mobile/lib/poster-columns';
import { useClient } from '#mobile/lib/session';

const metadataOf = (hit: SearchHit) =>
  hit.type === 'show' ? hit.show.metadata : hit.item.metadata;

const cardOf = (hit: SearchHit, client: KromaClient, width: number) =>
  hit.type === 'show' ? showCard(hit.show, client, width) : movieCard(hit.item, client, width);

function NoTitles() {
  const t = useT();
  return (
    <EmptyState
      icon={<Icon name="user-x" size={34} thickness={1.8} color="textMuted" />}
      title={t('person.empty')}
    />
  );
}

/** One person on the phone once the library has answered: who they are, then
 *  every title it credits them in, or a note when it credits them in none. */
export function PersonFilmography({
  person,
  titles,
  detail,
}: Readonly<{ person: string; titles: SearchHit[]; detail: PersonDetail | null }>) {
  const t = useT();
  const client = useClient();
  const { cardW } = gridMetrics(useWindowDimensions().width);
  const cards = titles.map((hit) => cardOf(hit, client, cardW));
  const involvement = personInvolvement(titles.map(metadataOf), person);
  const name = detail?.name ?? person;

  return (
    <Screen padded={false}>
      <PageHeader title={name} />
      <PosterGrid
        cards={cards}
        header={
          <PersonProfile
            name={name}
            detail={detail}
            portrait={detail?.profileUrl ?? involvement.profileUrl}
            roles={roleLabels(t, involvement)}
            titleCount={titles.length}
          />
        }
        empty={<NoTitles />}
      />
    </Screen>
  );
}
