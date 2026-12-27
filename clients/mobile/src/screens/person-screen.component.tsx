import { percentDecoded, personName } from '@kromatv/core';
import { useQuery } from '@tanstack/react-query';
import { PersonFilmography } from '#mobile/components/person-filmography.component';
import { UnansweredPage } from '#mobile/components/unanswered-page.component';
import { providerCredits } from '#mobile/lib/discover';
import { useClient } from '#mobile/lib/session';

/** One person's page. `name` is how the app or a link names them: their name,
 *  or the provider's id. */
export function PersonScreen({ name }: Readonly<{ name: string }>) {
  const person = percentDecoded(name);
  const client = useClient();

  const credits = useQuery({ ...client.query.media.people(person), staleTime: 10 * 60_000 });
  // A query of its own: the biography is a provider lookup and must not hold up the filmography.
  const profile = useQuery({ ...client.query.media.person(person), staleTime: 60 * 60_000 });

  if (credits.data !== undefined) {
    return (
      <PersonFilmography
        person={credits.data.name}
        titles={credits.data.results}
        detail={profile.data?.person ?? null}
        credits={providerCredits(profile)}
      />
    );
  }
  return <UnansweredPage lookup={credits} title={personName(undefined, person) ?? ''} />;
}
