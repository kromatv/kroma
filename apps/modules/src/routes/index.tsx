import { SiteSearch } from '@kromatv/site-kit/site-search';
import { PageMain } from '@kromatv/ui/kit';
import { Box, Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { EmptyState } from '@kromatv/ui/kit/molecules/empty-state';
import { Pagination } from '@kromatv/ui/kit/molecules/pagination';
import { createFileRoute } from '@tanstack/react-router';
import { CommunityRegistries } from '#site/components/community-registries.component';
import { ModuleCard } from '#site/components/module-card.component';
import { RegistryUrl } from '#site/components/registry-url.component';
import { SiteFooter } from '#site/components/site-footer.component';
import { SiteHeader } from '#site/components/site-header.component';
import { sliceLabel, useModuleBrowse } from '#site/lib/browse';
import { getCatalog } from '#site/lib/get-catalog';
import { getCommunity } from '#site/lib/get-community';

export const Route = createFileRoute('/')({
  loader: async () => {
    const [catalog, community] = await Promise.all([getCatalog(), getCommunity()]);
    return { ...catalog, community };
  },
  component: Registry,
});

function Registry() {
  const { modules, generatedAt, registry, community } = Route.useLoaderData();
  const browse = useModuleBrowse(modules);
  const count = modules.length === 1 ? '1 module' : `${modules.length} modules`;
  const updated = generatedAt ? ` · updated ${generatedAt.slice(0, 10)}` : '';

  return (
    <Box bg="bg" minH="100%">
      <SiteHeader title="Module registry" />
      <PageMain>
        <Box px={28} py={32}>
          <Column gap={32} w="100%" maxW={1080} mx="auto">
            <Column gap={10}>
              <Text variant="h1">KROMA Modules</Text>
              <Text color="textMuted">
                Downloads, indexers, VPN, transcription: installed straight from your server's
                admin.
              </Text>
            </Column>

            <RegistryUrl
              title="Registry URL"
              url={registry}
              note={`Admin → Modules → Registries. ${count} available${updated}`}
            />

            <Column gap={20}>
              <Row gap={16} wrap between align="flex-end">
                <Column gap={4}>
                  <Text variant="overline" color="accentText">
                    Modules
                  </Text>
                  {browse.total > 0 ? (
                    <Text color="textDim" variant="meta">
                      {sliceLabel(browse)}
                    </Text>
                  ) : null}
                </Column>
                <SiteSearch
                  label="Search modules"
                  placeholder="Name, id or description"
                  value={browse.query}
                  onChange={browse.search}
                />
              </Row>

              {browse.items.length === 0 ? (
                <EmptyState.Root size="sm" icon="search">
                  <EmptyState.Title>No module matches</EmptyState.Title>
                  <EmptyState.Hint>Search by name, reverse-DNS id or description.</EmptyState.Hint>
                </EmptyState.Root>
              ) : (
                <Row gap={16} wrap align="stretch">
                  {browse.items.map((m) => (
                    <ModuleCard key={m.id} module={m} />
                  ))}
                </Row>
              )}

              {browse.pageCount > 1 ? (
                <Row justify="flex-end">
                  <Pagination.Root
                    label="Modules"
                    size="sm"
                    page={browse.page}
                    pageCount={browse.pageCount}
                    onPageChange={browse.goTo}
                  />
                </Row>
              ) : null}
            </Column>

            <CommunityRegistries registry={community.registry} registries={community.registries} />
          </Column>
        </Box>
      </PageMain>
      <SiteFooter registry={registry} />
    </Box>
  );
}
