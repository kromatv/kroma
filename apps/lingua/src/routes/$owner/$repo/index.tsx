import { Button } from '@kromatv/ui/kit/atoms/button';
import { createFileRoute } from '@tanstack/react-router';
import { EmptyNotice } from '#site/components/empty-notice.component';
import { LinguaPage } from '#site/components/lingua-page.component';
import { ProjectPage } from '#site/components/project-page.component';
import { RouteLink } from '#site/components/route-link.component';
import { getProject } from '#site/lib/loaders';
import { titled } from '#site/lib/page-title';
import { projectId } from '#site/lib/project-id';

export const Route = createFileRoute('/$owner/$repo/')({
  loader: ({ params }) => getProject({ data: { id: projectId(params) } }),
  head: ({ params }) => titled(projectId(params)),
  component: RepositoryPage,
});

function RepositoryPage() {
  const view = Route.useLoaderData();
  if (view) {
    return <ProjectPage view={view} />;
  }
  return (
    <LinguaPage>
      <EmptyNotice
        icon="folder-off"
        title="No such project"
        hint="Lingua does not translate this repository."
      >
        <Button icon="folders" label="See all projects" asChild>
          <RouteLink to="/" />
        </Button>
      </EmptyNotice>
    </LinguaPage>
  );
}
