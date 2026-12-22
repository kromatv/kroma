import { Button } from '@kromatv/ui/kit/atoms/button';
import { createFileRoute } from '@tanstack/react-router';
import { EditorPage } from '#site/components/editor-page.component';
import { EmptyNotice } from '#site/components/empty-notice.component';
import { LinguaPage } from '#site/components/lingua-page.component';
import { RouteLink } from '#site/components/route-link.component';
import { getNamespace } from '#site/lib/loaders';
import { titled } from '#site/lib/page-title';
import { projectId } from '#site/lib/project-id';

export const Route = createFileRoute('/$owner/$repo/$locale/$')({
  loader: ({ params }) => {
    const { _splat: file = '' } = params;
    return getNamespace({ data: { id: projectId(params), locale: params.locale, file } });
  },
  head: ({ loaderData, params }) => {
    const { _splat: file = '' } = params;
    return titled(file, loaderData?.locale.language.name ?? params.locale, projectId(params));
  },
  component: NamespacePage,
});

function NamespacePage() {
  const { owner, repo, locale, _splat: file = '' } = Route.useParams();
  const view = Route.useLoaderData();
  if (view) {
    return <EditorPage view={view} />;
  }
  return (
    <LinguaPage>
      <EmptyNotice
        icon="file-off"
        title="No such section"
        hint={`The source has no ${file} section.`}
      >
        <Button icon="list" label="See every section" asChild>
          <RouteLink to="/$owner/$repo/$locale" params={{ owner, repo, locale }} />
        </Button>
      </EmptyNotice>
    </LinguaPage>
  );
}
