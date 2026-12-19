import { useQuery } from '@tanstack/react-query';
import { setEntityCatalogAsync } from 'expo-app-intents';
import { useEffect, useMemo } from 'react';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { keepPosters, showTitles } from './app-intents-setup';
import { catalogKeeper, systemCatalog } from './catalog-sync';

const keeper = catalogKeeper({ publish: setEntityCatalogAsync, keepPosters, showTitles });

/** Keeps the catalog Siri, Shortcuts and Spotlight find titles in equal to the
 *  signed-in account's library, posters included, and empties it once that
 *  account is gone. A screen drawn again keeps it as it is. */
export function useTitleCatalog(): void {
  const client = useClient();
  const t = useT();
  const movies = useQuery(client.query.media.movieCards()).data;
  const shows = useQuery(client.query.media.showCards()).data;
  const { resolve } = client.media.artwork;
  const catalog = useMemo(
    () =>
      systemCatalog(movies, shows, {
        kinds: { movie: t('content.film'), show: t('content.series') },
        artwork: resolve,
      }),
    [movies, shows, t, resolve],
  );

  useEffect(() => {
    if (catalog) {
      keeper.sync(catalog);
    }
  }, [catalog]);
  useEffect(() => keeper.hold(), []);
}
