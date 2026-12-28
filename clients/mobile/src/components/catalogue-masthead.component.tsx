import type { KromaClient } from '@kromatv/client';
import { genreLabel, sizedImageUrl } from '@kromatv/core';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { CatalogueHeader } from './catalogue-header.component';
import type { CatalogueTitle, CatalogueView } from './catalogue-view.hook';
import { GenreFilterChip } from './genre-chip.component';
import { LanguageChip } from './language-chip.component';
import { SortChip } from './sort-chip.component';

const BACKDROP_WIDTH = 1200;

const ratingOf = ({ metadata }: CatalogueTitle) => metadata?.rating ?? -1;

function bestBackdrop(titles: readonly CatalogueTitle[], client: KromaClient): string | null {
  const best = titles
    .filter((title) => client.media.artwork.backdropFor(title) !== null)
    .reduce<CatalogueTitle | null>(
      (top, title) => (top && ratingOf(top) >= ratingOf(title) ? top : title),
      null,
    );
  return best && sizedImageUrl(client.media.artwork.backdropFor(best), BACKDROP_WIDTH);
}

interface CatalogueMastheadProps {
  title: string;
  kind: 'movie' | 'show';
  view: CatalogueView;
  insetRight: number;
}

/** The masthead over what a catalogue tab shows: the genre picked, the count of
 *  its titles, and the art of the best rated one. */
export function CatalogueMasthead(props: Readonly<CatalogueMastheadProps>) {
  const { view, kind, ...heading } = props;
  const t = useT();
  const client = useClient();
  const counted = kind === 'show' ? 'browse.count.series' : 'browse.count.movies';
  return (
    <CatalogueHeader
      {...heading}
      eyebrow={view.genre ? genreLabel(t, view.genre.name) : t('browse.library')}
      countText={t(counted, { count: view.titles.length })}
      backdrop={bestBackdrop(view.kept, client)}
    >
      <GenreFilterChip titles={view.titled} genre={view.genre} onGenre={view.setGenre} />
      <SortChip sort={view.sort} onSort={view.setSort} />
      <LanguageFilters {...view} />
    </CatalogueHeader>
  );
}

function LanguageFilters({ streams, spoken, setSpoken }: Readonly<CatalogueView>) {
  return streams.map(({ stream, languages }) => (
    <LanguageChip
      key={stream}
      stream={stream}
      languages={languages}
      value={spoken[stream]}
      onValueChange={(code) => setSpoken((was) => ({ ...was, [stream]: code }))}
    />
  ));
}
