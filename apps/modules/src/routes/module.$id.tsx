import { createFileRoute } from '@tanstack/react-router';
import { ModulePage } from '#site/components/module-page.component';
import { getCatalog } from '#site/lib/get-catalog';
import { getModuleHistory } from '#site/lib/get-module';

export const Route = createFileRoute('/module/$id')({
  loader: async ({ params }) => {
    const [{ modules, registry }, history] = await Promise.all([
      getCatalog(),
      getModuleHistory({ data: { id: params.id } }),
    ]);
    const module = modules.find((m) => m.id === params.id) ?? null;
    return { module, modules, registry, history };
  },
  component: Page,
});

function Page() {
  return <ModulePage {...Route.useLoaderData()} />;
}
