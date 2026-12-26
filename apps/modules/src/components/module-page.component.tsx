import { styles } from '@kromatv/ui/kit';
import { Box, Row } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { EmptyState } from '@kromatv/ui/kit/molecules/empty-state';
import { ModuleBanner } from '#site/components/module-banner.component';
import { ModuleHeadlines } from '#site/components/module-headlines.component';
import { ModuleHistory } from '#site/components/module-history.component';
import { ModuleInformation } from '#site/components/module-information.component';
import { ModuleInstall } from '#site/components/module-install.component';
import { ModuleRelated } from '#site/components/module-related.component';
import { ModuleScreenshots } from '#site/components/module-screenshots.component';
import { ModuleStory } from '#site/components/module-story.component';
import { SitePage } from '#site/components/site-page.component';
import type { VersionRow } from '#site/lib/history';
import type { ListedModule } from '#site/lib/listed-module';

interface DetailsProps {
  module: ListedModule;
  /** The whole catalog, for the modules this one goes with. */
  modules: readonly ListedModule[];
  history: VersionRow[];
}

function Details({ module, modules, history }: Readonly<DetailsProps>) {
  return (
    <>
      <ModuleBanner module={module} />
      <ModuleHeadlines module={module} />
      <ModuleInstall name={module.name} />
      <Box style={s.columns}>
        <Box style={s.main}>
          <ModuleScreenshots addresses={module.screenshots} />
          <ModuleStory module={module} />
          <ModuleHistory rows={history} />
        </Box>
        <Box style={s.aside}>
          <ModuleInformation module={module} released={history[0]?.publishedAt} />
        </Box>
      </Box>
      <ModuleRelated module={module} modules={modules} />
    </>
  );
}

function Unknown() {
  return (
    <EmptyState.Root icon="package-off">
      <EmptyState.Title>No such module</EmptyState.Title>
      <EmptyState.Hint>The store does not list it, or no longer does.</EmptyState.Hint>
    </EmptyState.Root>
  );
}

interface ModulePageProps extends Omit<DetailsProps, 'module'> {
  /** The module of the address, or `null` for one the catalog does not list. */
  module: ListedModule | null;
  registry: string;
}

/** The page of one module. */
export function ModulePage({ module, registry, ...rest }: Readonly<ModulePageProps>) {
  return (
    <SitePage registry={registry}>
      <Row ms={-12} mb={-24}>
        <Button variant="ghost" size="sm" icon="chevron-left" label="All modules" href="/" />
      </Row>
      {module ? <Details module={module} {...rest} /> : <Unknown />}
    </SitePage>
  );
}

const s = styles({
  columns: { gap: 40, '@lg': { row: true, align: 'flex-start', gap: 48 } },
  main: { gap: 40, minW: 0, '@lg': { flex: 1 } },
  aside: { gap: 28, minW: 0, '@lg': { w: 360 } },
});
