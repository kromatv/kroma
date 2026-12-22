import { Button } from '@kromatv/ui/kit/atoms/button';
import { createFileRoute } from '@tanstack/react-router';
import { EmptyNotice } from '#site/components/empty-notice.component';
import { LanguagePage } from '#site/components/language-page.component';
import { LinguaPage } from '#site/components/lingua-page.component';
import { RouteLink } from '#site/components/route-link.component';
import { Trail } from '#site/components/trail.component';
import { getLocale } from '#site/lib/loaders';
import { titled } from '#site/lib/page-title';
import { projectId } from '#site/lib/project-id';

export const Route = createFileRoute('/$owner/$repo/$locale/')({
  loader: ({ params }) => getLocale({ data: { id: projectId(params), locale: params.locale } }),
  head: ({ loaderData, params }) =>
    titled(loaderData?.locale.language.name ?? params.locale, projectId(params)),
  component: LocalePage,
});

function LocalePage() {
  const { owner, repo } = Route.useParams();
  const view = Route.useLoaderData();
  if (view) {
    return <LanguagePage view={view} />;
  }
  return (
    <LinguaPage>
      <Trail project={projectId({ owner, repo })} />
      <EmptyNotice
        icon="language-off"
        title="No such language"
        hint="This project does not offer this language."
      >
        <Button icon="language" label="See its languages" asChild>
          <RouteLink to="/$owner/$repo" params={{ owner, repo }} />
        </Button>
      </EmptyNotice>
    </LinguaPage>
  );
}
