import type { KromaClient } from '@kromatv/client';
import type { PersonDetailResponse, SearchHit } from '@kromatv/client/media';
import { creditsOutsideLibrary, personInvolvement, roleLabels } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import type { CatalogEntry } from '#web/features/catalog/catalog-grid.component';
import { personName } from '#web/features/catalog/person/person-name';
import { toMovieView, toShowView } from '#web/shared/lib/connection/api';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const NOTHING_KNOWN: Pick<PersonDetailResponse, 'person' | 'credits'> = { credits: [] };

const metadataOf = (hit: SearchHit) =>
  hit.type === 'show' ? hit.show.metadata : hit.item.metadata;

const entryOf = (client: KromaClient, hit: SearchHit): CatalogEntry =>
  hit.type === 'show'
    ? { kind: 'show', show: toShowView(client, hit.show) }
    : { kind: 'movie', movie: toMovieView(client, hit.item) };

/** Who `person` is and what they did, from the credits the library holds and
 *  what the provider knows of them, which may never come. */
export function usePerson(person: string) {
  const t = useT();
  const { client, queries } = useWebRuntime();
  const { data: credits } = useSuspenseQuery(queries.catalogQueries.personCredits(person));
  const { data: profile = NOTHING_KNOWN } = useQuery(queries.catalogQueries.personDetails(person));
  const detail = profile.person ?? null;
  const involvement = personInvolvement(credits.results.map(metadataOf), credits.name);

  return {
    name: personName(detail?.name, credits.name) ?? t('person.unnamed'),
    detail,
    portrait: detail?.profileUrl ?? involvement.profileUrl,
    roles: roleLabels(t, involvement),
    held: credits.results.map((hit) => entryOf(client, hit)),
    elsewhere: creditsOutsideLibrary(profile.credits, credits.results),
  };
}
