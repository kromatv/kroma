import type { PersonTarget } from '@kromatv/app';
import { personSegment } from '@kromatv/core';
import type { useRouter } from '@tanstack/react-router';
import type { ViewProps } from 'react-native';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

/** The anchor to somebody's own page. */
export function PersonLink({ name, tmdbId, ...host }: Readonly<PersonTarget & ViewProps>) {
  return (
    <RouteLink
      to="/people/$person"
      params={{ person: personSegment({ name, tmdbId }) }}
      {...host}
    />
  );
}

/** Goes to somebody's own page from a press. */
export function openPerson(
  router: Pick<ReturnType<typeof useRouter>, 'navigate'>,
  person: PersonTarget,
): void {
  void router.navigate({ to: '/people/$person', params: { person: personSegment(person) } });
}
