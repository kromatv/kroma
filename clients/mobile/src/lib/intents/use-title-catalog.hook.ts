import { useQuery } from '@tanstack/react-query';
import { setEntityCatalogAsync } from 'expo-app-intents';
import { useEffect, useMemo } from 'react';
import { useT } from '#mobile/lib/i18n';
import { useQuiet } from '#mobile/lib/quiet.hook';
import { useClient } from '#mobile/lib/session';
import { keepPosters, showTitles } from './app-intents-setup';
import { catalogKeeper, systemCatalog } from './catalog-sync';

const keeper = catalogKeeper({ publish: setEntityCatalogAsync, keepPosters, showTitles });

/** Keeps the catalog Siri, Shortcuts and Spotlight find titles in equal to the
 *  signed-in account's library, posters included, and empties it once that
 *  account is gone. A screen drawn again keeps it as it is, and a page being
 *  opened comes before it. */
export function useTitleCatalog(): void {
  const client = useClient();
  const t = useT();
  const quiet = useQuiet();
  const movies = useQuery({ ...client.query.media.movieCards(), enabled: quiet }).data;
  const shows = useQuery({ ...client.query.media.showCards(), enabled: quiet }).data;
  const { resolve } = client.media.artwork;
  const catalog = useMemo(
    () =>
      quiet
        ? systemCatalog(movies, shows, {
            kinds: { movie: t('content.film'), show: t('content.series') },
            artwork: resolve,
          })
        : null,
    [quiet, movies, shows, t, resolve],
  );

  useEffect(() => {
    if (catalog) {
      keeper.sync(catalog);
    }
  }, [catalog]);
  useEffect(() => keeper.hold(), []);
}
