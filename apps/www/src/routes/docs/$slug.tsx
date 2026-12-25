import { createFileRoute, notFound, useParams } from '@tanstack/react-router';
import { DocPage } from '#site/components/docs/doc-page.component';
import { guideHead, loadGuide } from '#site/lib/doc-route';
import { isDocSlug } from '#site/lib/docs';

export const Route = createFileRoute('/docs/$slug')({
  loader: ({ params }) => {
    if (params.slug === 'index') {
      throw notFound();
    }
    return loadGuide(params.slug);
  },
  head: ({ loaderData }) => guideHead(loaderData),
  component: Guide,
});

function Guide() {
  const slug = useParams({ strict: false }).slug;
  return slug && isDocSlug(slug) ? <DocPage slug={slug} /> : null;
}
