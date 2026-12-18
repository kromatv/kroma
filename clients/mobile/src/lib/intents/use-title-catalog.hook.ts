import { useQuery } from '@tanstack/react-query';
import { type AppIntentEntity, setEntityCatalogAsync } from 'expo-app-intents';
import { useEffect, useMemo } from 'react';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { loadedCatalog, TITLE_CATALOG } from './title-catalog';

function publish(entities: AppIntentEntity[]) {
  setEntityCatalogAsync(TITLE_CATALOG, entities).catch(() => undefined);
}

/** Keeps the catalog Siri, Shortcuts and Spotlight find titles in equal to the
 *  signed-in account's library, and empties it once that account is gone. */
export function useTitleCatalog(): void {
  const client = useClient();
  const t = useT();
  const movies = useQuery(client.query.media.movieCards()).data;
  const shows = useQuery(client.query.media.showCards()).data;
  const entities = useMemo(
    () => loadedCatalog(movies, shows, { movie: t('content.film'), show: t('content.series') }),
    [movies, shows, t],
  );

  useEffect(() => {
    if (entities) {
      publish(entities);
    }
  }, [entities]);
  useEffect(() => () => publish([]), []);
}
