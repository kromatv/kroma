import { useQuery } from '@tanstack/react-query';
import { reindexEntitiesAsync, setEntityCatalogAsync } from 'expo-app-intents';
import { useEffect, useMemo } from 'react';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import {
  type CatalogSystem,
  EMPTY_CATALOG,
  serially,
  syncCatalog,
  systemCatalog,
} from './catalog-sync';
import { keepPosters } from './spotlight-posters';

const SYSTEM: CatalogSystem = {
  publish: setEntityCatalogAsync,
  keepPosters,
  reindex: reindexEntitiesAsync,
};

const run = serially();

/** Keeps the catalog Siri, Shortcuts and Spotlight find titles in equal to the
 *  signed-in account's library, posters included, and empties it once that
 *  account is gone. */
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
      run(() => syncCatalog(catalog, SYSTEM));
    }
  }, [catalog]);
  useEffect(() => () => run(() => syncCatalog(EMPTY_CATALOG, SYSTEM)), []);
}
