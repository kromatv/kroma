import { posterWidth } from '@kromatv/app';
import type { MediaCard, ShowCard } from '@kromatv/client/media';
import { genreLabel, genreSegment, hasGenre, type SortMode, sortTitles } from '@kromatv/core';
import { EmptyState } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { type CardModel, movieCard, showCard } from '#mobile/components/cards';
import { FadingRow } from '#mobile/components/fading-row.component';
import { GenreDoorChip } from '#mobile/components/genre-chip.component';
import { KindChips } from '#mobile/components/kind-chips.component';
import { PageHeader } from '#mobile/components/page-header.component';
import { PosterGrid } from '#mobile/components/poster-grid.component';
import { SortChip } from '#mobile/components/sort-chip.component';
import { Screen } from '#mobile/components/ui';
import { UnansweredPage } from '#mobile/components/unanswered-page.component';
import { useGenreCatalogue } from '#mobile/lib/genre-catalogue.hook';
import { isShow, type TitleFilter, titlesOf } from '#mobile/lib/home-filter';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { spacing } from '#mobile/lib/theme';

type Titles = readonly (MediaCard | ShowCard)[];

interface GenreScreenProps {
  genre: string;
  kind: TitleFilter;
}

/** The titles of one genre, films and series together, with the other genres
 *  one press away. */
export function GenreScreen({ genre, kind }: Readonly<GenreScreenProps>) {
  const t = useT();
  const catalogue = useGenreCatalogue();

  if (catalogue.data === undefined) {
    return <UnansweredPage lookup={catalogue} title={genreLabel(t, genre)} />;
  }
  const titles = catalogue.data.filter((entry) => hasGenre(entry, genre));
  return <GenrePage genre={genre} opensOn={kind} titles={titles} />;
}

function useCards(titles: Titles): CardModel[] {
  const client = useClient();
  const width = posterWidth(useWindowDimensions().width);
  return titles.map((entry) =>
    isShow(entry) ? showCard(entry, client, width) : movieCard(entry, client, width),
  );
}

interface GenrePageProps {
  genre: string;
  opensOn: TitleFilter;
  titles: Titles;
}

function GenrePage({ genre, opensOn, titles }: Readonly<GenrePageProps>) {
  const t = useT();
  const [kind, setKind] = useState(opensOn);
  const [sort, setSort] = useState<SortMode>('rating');
  const cards = useCards(sortTitles(titlesOf(titles, kind), sort));

  return (
    <Screen padded={false} scrolls>
      <PageHeader title={genreLabel(t, genre)} />
      <PosterGrid
        cards={cards}
        header={
          <FadingRow start={spacing.md} end={spacing.md}>
            <OtherGenres genre={genre} kind={kind} />
            {titles.some(isShow) && !titles.every(isShow) ? (
              <KindChips kind={kind} onKind={setKind} />
            ) : null}
            <SortChip sort={sort} onSort={setSort} />
          </FadingRow>
        }
        empty={
          <EmptyState.Root layout="fill" icon="movie">
            <EmptyState.Title>{t('search.noResults')}</EmptyState.Title>
          </EmptyState.Root>
        }
      />
    </Screen>
  );
}

function OtherGenres({ genre, kind }: Readonly<GenreScreenProps>) {
  const router = useRouter();
  return (
    <GenreDoorChip
      icon="category"
      kind={kind}
      genre={genre}
      onPick={(slug) => router.setParams({ name: genreSegment(slug) })}
    />
  );
}
