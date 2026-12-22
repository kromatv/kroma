import { Column } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { Callout } from '@kromatv/ui/kit/molecules/callout';
import { PageHeader } from '@kromatv/ui/kit/molecules/page-header';
import { createFileRoute } from '@tanstack/react-router';
import { LinguaPage } from '#site/components/lingua-page.component';
import { RepositoriesStep } from '#site/components/repositories-step.component';
import { RouteLink } from '#site/components/route-link.component';
import { SignInStep } from '#site/components/sign-in-step.component';
import { counted } from '#site/lib/counted';
import { getSetup } from '#site/lib/loaders';
import { titled } from '#site/lib/page-title';
import { repositoriesState } from '#site/lib/sync-facts';
import { usePollWhileReading } from '#site/lib/use-poll-while-reading.hook';

export const Route = createFileRoute('/setup')({
  loader: () => getSetup(),
  head: () => titled('Status'),
  component: SetupPage,
});

function AllDone({ repositories }: Readonly<{ repositories: number }>) {
  return (
    <Callout.Root tone="success" icon="circle-check">
      <Callout.Title>Lingua is set up</Callout.Title>
      <Callout.Detail>
        {`People can sign in, and Lingua translates ${counted(repositories, 'project')}.`}
      </Callout.Detail>
      <Callout.Actions>
        <Button size="sm" icon="folders" label="Go to projects" asChild>
          <RouteLink to="/" />
        </Button>
      </Callout.Actions>
    </Callout.Root>
  );
}

function SetupPage() {
  const { viewer, origin, signIn, repositories } = Route.useLoaderData();
  const syncs = repositories.map((repository) => repository.sync);
  const done = signIn && repositoriesState(syncs) === 'done';
  usePollWhileReading(syncs);
  return (
    <LinguaPage>
      <PageHeader.Root>
        <PageHeader.Title>Status</PageHeader.Title>
        <PageHeader.Subtitle>
          Where each repository’s sync stands, and how people sign in to this Lingua.
        </PageHeader.Subtitle>
      </PageHeader.Root>
      {done ? <AllDone repositories={repositories.length} /> : null}
      <Column gap={16}>
        <RepositoriesStep repositories={repositories} canSync={viewer !== null} />
        <SignInStep origin={origin} signIn={signIn} />
      </Column>
    </LinguaPage>
  );
}
