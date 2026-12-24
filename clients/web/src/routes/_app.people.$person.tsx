import { PersonProfile } from '@kromatv/app';
import { PageHeader } from '@kromatv/ui/kit';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { PersonTitles } from '#web/features/catalog/person/person-titles.component';
import { usePerson } from '#web/features/catalog/person/use-person.hook';
import { isAuthed } from '#web/shared/lib/connection/api';
import { PageFrame, PageSkeleton } from '#web/shared/ui';

export const Route = createFileRoute('/_app/people/$person')({
  loader: async ({ params, context: { runtime: webRuntime, queryClient } }) => {
    if (!isAuthed()) {
      throw redirect({ to: '/' });
    }
    void queryClient.prefetchQuery(webRuntime.queries.catalogQueries.personDetails(params.person));
    await queryClient.ensureQueryData(
      webRuntime.queries.catalogQueries.personCredits(params.person),
    );
  },
  pendingComponent: () => <PageSkeleton rails={0} />,
  component: PersonPage,
});

function PersonPage() {
  const { held, elsewhere, ...who } = usePerson(Route.useParams().person);
  return (
    <PageFrame>
      <PersonProfile
        {...who}
        titleCount={held.length}
        heading={<PageHeader.Title>{who.name}</PageHeader.Title>}
      />
      <PersonTitles held={held} elsewhere={elsewhere} />
    </PageFrame>
  );
}
