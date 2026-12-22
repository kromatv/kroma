import { Column } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { PageHeader } from '@kromatv/ui/kit/molecules/page-header';
import { createFileRoute } from '@tanstack/react-router';
import { ContributionCard } from '#site/components/contribution-card.component';
import { EmptyNotice } from '#site/components/empty-notice.component';
import { LinguaPage } from '#site/components/lingua-page.component';
import { RouteLink } from '#site/components/route-link.component';
import { SignInButton } from '#site/components/sign-in-button.component';
import { getContributions } from '#site/lib/loaders';
import { titled } from '#site/lib/page-title';
import type { Contribution } from '#site/lib/views';

export const Route = createFileRoute('/contributions')({
  loader: () => getContributions(),
  head: () => titled('My contributions'),
  component: ContributionsPage,
});

function SignedOut() {
  return (
    <EmptyNotice
      icon="lock"
      title="Sign in to see your contributions"
      hint="Your unsent changes and open pull requests, in every project and language."
    >
      <SignInButton />
    </EmptyNotice>
  );
}

function Contributions({ contributions }: Readonly<{ contributions: readonly Contribution[] }>) {
  if (contributions.length === 0) {
    return (
      <EmptyNotice
        icon="git-pull-request"
        title="Nothing waiting"
        hint="Translate a few messages and they show here until a maintainer merges them."
      >
        <Button icon="folders" label="Pick a project" asChild>
          <RouteLink to="/" />
        </Button>
      </EmptyNotice>
    );
  }
  return (
    <Column gap={12}>
      {contributions.map((contribution) => (
        <ContributionCard
          key={`${contribution.project}/${contribution.language.tag}`}
          contribution={contribution}
        />
      ))}
    </Column>
  );
}

function ContributionsPage() {
  const { viewer, contributions } = Route.useLoaderData();
  return (
    <LinguaPage>
      <PageHeader.Root>
        <PageHeader.Title>My contributions</PageHeader.Title>
        <PageHeader.Subtitle>
          Your unsent changes and open pull requests, language by language.
        </PageHeader.Subtitle>
      </PageHeader.Root>
      {viewer === null ? <SignedOut /> : <Contributions contributions={contributions} />}
    </LinguaPage>
  );
}
