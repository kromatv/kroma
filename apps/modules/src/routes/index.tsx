import { SiteSearch } from '@kromatv/site-kit/site-search';
import { Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { EmptyState } from '@kromatv/ui/kit/molecules/empty-state';
import { Section } from '@kromatv/ui/kit/molecules/section';
import { createFileRoute } from '@tanstack/react-router';
import { CommunityRegistries } from '#site/components/community-registries.component';
import { ModuleShowcase } from '#site/components/module-showcase.component';
import { ModuleTiles } from '#site/components/module-tiles.component';
import { SitePage } from '#site/components/site-page.component';
import { useModuleSearch } from '#site/lib/module-search.hook';
import { getCatalog } from '#site/lib/get-catalog';
import { getCommunity } from '#site/lib/get-community';
import type { ListedModule } from '#site/lib/listed-module';
import { featuredIn, shelvesOf } from '#site/lib/shelves';

export const Route = createFileRoute('/')({
  loader: async () => {
    const [catalog, community] = await Promise.all([getCatalog(), getCommunity()]);
    return { ...catalog, community };
  },
  component: Store,
});

function Front({ modules }: Readonly<{ modules: readonly ListedModule[] }>) {
  return (
    <>
      <ModuleShowcase modules={featuredIn(modules)} />
      {shelvesOf(modules).map((shelf) => (
        <Section.Root key={shelf.title}>
          <Section.Header>
            <Section.Title size="shelf">{shelf.title}</Section.Title>
          </Section.Header>
          <ModuleTiles modules={shelf.modules} />
        </Section.Root>
      ))}
    </>
  );
}

function Found({ modules }: Readonly<{ modules: readonly ListedModule[] }>) {
  return modules.length > 0 ? (
    <ModuleTiles modules={modules} />
  ) : (
    <EmptyState.Root size="sm" icon="search">
      <EmptyState.Title>No module matches</EmptyState.Title>
      <EmptyState.Hint>Try another word, or a module's id.</EmptyState.Hint>
    </EmptyState.Root>
  );
}

function Store() {
  const { modules, registry, community } = Route.useLoaderData();
  const { query, search, found } = useModuleSearch(modules);
  return (
    <SitePage registry={registry}>
      <Row gap={20} wrap between align="flex-end">
        <Column gap={8} grow={1} shrink={1} basis={320}>
          <Text variant="h1">Add to your KROMA</Text>
          <Text color="textMuted">
            Free modules for your server. Install them from its own store, under Admin, Modules.
          </Text>
        </Column>
        <SiteSearch
          label="Search modules"
          placeholder="Search modules"
          value={query}
          onChange={search}
        />
      </Row>
      {found ? <Found modules={found} /> : <Front modules={modules} />}
      <CommunityRegistries registry={community.registry} registries={community.registries} />
    </SitePage>
  );
}
