import { PersonProfile } from '@kromatv/app';
import { useT } from '@kromatv/ui';
import { BackButton, Box, PageHeader } from '@kromatv/ui/kit';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { PersonTitles } from '#web/features/catalog/person/person-titles.component';
import { usePerson } from '#web/features/catalog/person/use-person.hook';
import { isAuthed } from '#web/shared/lib/connection/api';
import { useBack } from '#web/shared/lib/navigation/use-back.hook';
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
  const t = useT();
  const back = useBack('/');
  const { held, elsewhere, ...who } = usePerson(Route.useParams().person);
  return (
    <PageFrame>
      <Box mb={16}>
        <BackButton diameter={36} label={t('common.back')} onPress={back} />
      </Box>
      <PersonProfile
        {...who}
        titleCount={held.length}
        heading={<PageHeader.Title>{who.name}</PageHeader.Title>}
      />
      <PersonTitles held={held} elsewhere={elsewhere} />
    </PageFrame>
  );
}
