import { styles } from '@kromatv/ui/kit';
import { Box } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { PageHeader } from '@kromatv/ui/kit/molecules/page-header';
import { createFileRoute } from '@tanstack/react-router';
import { EmptyNotice } from '#site/components/empty-notice.component';
import { HowItWorks } from '#site/components/how-it-works.component';
import { LinguaPage } from '#site/components/lingua-page.component';
import { ProjectCard } from '#site/components/project-card.component';
import { RouteLink } from '#site/components/route-link.component';
import { SignInButton } from '#site/components/sign-in-button.component';
import { getHome } from '#site/lib/loaders';
import { usePollWhileReading } from '#site/lib/use-poll-while-reading.hook';
import { useSite } from '#site/lib/use-site.hook';
import type { ProjectSummary } from '#site/lib/views';

export const Route = createFileRoute('/')({
  loader: () => getHome(),
  component: Home,
});

const s = styles({
  projects: { gap: 16, align: 'stretch', '@md': { row: true, wrap: true } },
  project: { grow: 1, shrink: 1, basis: 'auto', '@md': { basis: 360 } },
});

function Projects({ projects }: Readonly<{ projects: readonly ProjectSummary[] }>) {
  if (projects.length === 0) {
    return (
      <EmptyNotice
        icon="language"
        title="No project yet"
        hint="Lingua translates the public repositories its LINGUA_PROJECTS variable lists, each with a lingua.json at its root. None is listed yet, or none has been read yet."
      >
        <Button icon="settings" label="Set up Lingua" asChild>
          <RouteLink to="/setup" />
        </Button>
      </EmptyNotice>
    );
  }
  return (
    <Box style={s.projects}>
      {projects.map((project) => (
        <Box key={project.id} style={s.project}>
          <ProjectCard project={project} />
        </Box>
      ))}
    </Box>
  );
}

function Home() {
  const { viewer, projects } = Route.useLoaderData();
  const site = useSite();
  usePollWhileReading(projects.map((project) => project.sync));
  return (
    <LinguaPage>
      <PageHeader.Root>
        <PageHeader.Title>Projects</PageHeader.Title>
        <PageHeader.Subtitle>
          Pick a project and a language, fix or add messages, and send them as one pull request.
        </PageHeader.Subtitle>
        {viewer === null && site?.signIn ? (
          <PageHeader.Actions>
            <SignInButton size="sm" label="Sign in to translate" />
          </PageHeader.Actions>
        ) : null}
      </PageHeader.Root>
      <Projects projects={projects} />
      <HowItWorks />
    </LinguaPage>
  );
}
