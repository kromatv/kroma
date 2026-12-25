import { createFileRoute } from '@tanstack/react-router';
import { DocPage } from '#site/components/docs/doc-page.component';
import { guideHead, loadGuide } from '#site/lib/doc-route';

export const Route = createFileRoute('/docs/')({
  loader: () => loadGuide('index'),
  head: ({ loaderData }) => guideHead(loaderData),
  component: () => <DocPage slug="index" />,
});
