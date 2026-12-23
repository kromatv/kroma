import { PageMain } from '@kromatv/ui/kit';
import { Box, Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { EmptyState } from '@kromatv/ui/kit/molecules/empty-state';
import { createFileRoute } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { ModuleHero } from '#site/components/module-hero.component';
import { ModuleHistory } from '#site/components/module-history.component';
import { RegistryUrl } from '#site/components/registry-url.component';
import { SiteFooter } from '#site/components/site-footer.component';
import { SiteHeader } from '#site/components/site-header.component';
import { getCatalog } from '#site/lib/get-catalog';
import { getModuleHistory } from '#site/lib/get-module';

export const Route = createFileRoute('/module/$id')({
  loader: async ({ params }) => {
    const [catalog, history] = await Promise.all([
      getCatalog(),
      getModuleHistory({ data: { id: params.id } }),
    ]);
    return {
      module: catalog.modules.find((m) => m.id === params.id) ?? null,
      registry: catalog.registry,
      history,
      id: params.id,
    };
  },
  component: ModulePage,
});

function Page({ children, registry }: Readonly<{ children: ReactNode; registry: string }>) {
  return (
    <Box bg="bg" minH="100%">
      <SiteHeader title="Module registry" />
      <PageMain>
        <Box px={28} py={32}>
          <Column gap={28} w="100%" maxW={1080} mx="auto">
            <Row>
              <Button variant="ghost" size="sm" icon="chevron-left" label="All modules" href="/" />
            </Row>
            {children}
          </Column>
        </Box>
      </PageMain>
      <SiteFooter registry={registry} />
    </Box>
  );
}

function ModulePage() {
  const { module, registry, history, id } = Route.useLoaderData();

  if (!module) {
    return (
      <Page registry={registry}>
        <EmptyState.Root icon="package-off">
          <EmptyState.Title>No such module</EmptyState.Title>
          <EmptyState.Hint>{`The registry does not list ${id}.`}</EmptyState.Hint>
        </EmptyState.Root>
      </Page>
    );
  }

  return (
    <Page registry={registry}>
      <ModuleHero module={module} />
      <ModuleHistory rows={history} />
      <RegistryUrl url={registry} note="Admin → Modules → Registries, then install from there." />
    </Page>
  );
}
