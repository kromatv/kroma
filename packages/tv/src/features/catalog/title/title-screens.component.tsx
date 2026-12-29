import { useFlag } from '@kromatv/core/react';
import { TvFilmPage } from '#tv/features/catalog/title/film-page.component';
import { TvSeriesPage } from '#tv/features/catalog/title/series-page.component';
import { TvMovieDetail } from '#tv/features/catalog/tv-movie-detail.component';
import { TvShowDetail } from '#tv/features/catalog/tv-show-detail.component';
import { useParams } from '#tv/shared/navigation/router';

/** The page of a film, new behind its flag, or of an episode opened on its own. */
export function TvMovie() {
  const { item } = useParams('movie');
  const shaped = useFlag('newTitlePages') && item.kind === 'movie';
  return shaped ? <TvFilmPage /> : <TvMovieDetail />;
}

/** The page of a series, new behind its flag. */
export function TvShow() {
  return useFlag('newTitlePages') ? <TvSeriesPage /> : <TvShowDetail />;
}
