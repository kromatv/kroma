import type { ModuleAbout } from '@kromatv/client/modules';
import { useLocale, useT } from '@kromatv/ui';
import { Box, ExpandableText, Section, styles } from '@kromatv/ui/kit';
import { aboutOf } from '#admin/features/modules/module-about';
import { wordsOf } from '#admin/features/modules/module-identity';
import { ModuleInfo, ModuleLinks } from '#admin/features/modules/module-info.component';
import { newsOf } from '#admin/features/modules/module-news';
import { ModuleNews } from '#admin/features/modules/module-news.component';
import { permissionSourceOf } from '#admin/features/modules/module-permission-source';
import { SecurityCard } from '#admin/features/modules/module-permissions-card.component';
import { ModuleScreenshots } from '#admin/features/modules/module-screenshots.component';
import { screenshotsOf } from '#admin/features/modules/module-screenshots';
import { RelatedModules } from '#admin/features/modules/module-relations.component';
import { relationsOf } from '#admin/features/modules/module-relations';
import { ModuleVersions } from '#admin/features/modules/module-versions.component';
import type { ModuleView } from '#admin/features/modules/module-view';
import { useStepAtLeast } from '#admin/shared/console/step-at-least.hook';
import { DetailPlaces } from '#admin/shared/module-permissions/module-places-section.component';

const LINES = 6;

function About({ description }: Readonly<{ description: string }>) {
  const t = useT();
  return description ? (
    <Section.Root>
      <Section.Header>
        <Section.Title>{t('admin.moduleStore.about')}</Section.Title>
      </Section.Header>
      <ExpandableText variant="body" lines={LINES} moreLabel={t('admin.moduleStore.more')}>
        {description}
      </ExpandableText>
    </Section.Root>
  ) : null;
}

interface SideProps {
  view: ModuleView;
  name: string;
  about: ModuleAbout;
}

function Side({ view, name, about }: Readonly<SideProps>) {
  const { module, catalog } = view;
  const { id, installed, entry } = module;
  return (
    <Box style={s.side}>
      <SecurityCard
        id={id}
        name={name}
        source={permissionSourceOf({ installed, entry, catalog })}
      />
      {useStepAtLeast('lg') ? null : <ModuleInfo module={module} about={about} catalog={catalog} />}
      <ModuleLinks about={about} />
    </Box>
  );
}

interface ModuleOverviewProps {
  view: ModuleView;
  onOpen: (id: string) => void;
  onInstall: (version: string) => void;
  onKept: () => void;
}

/** What a module is, for someone deciding whether to install it: what it does,
 *  what changed, where it shows up, the modules it goes with, the versions of it there are,
 *  what it may reach, who made it and where its source and its licence are. */
export function ModuleOverview({ view, onOpen, ...on }: Readonly<ModuleOverviewProps>) {
  const { module, known, catalog } = view;
  const { installed, entry } = module;
  const locale = useLocale();
  const words = wordsOf(module, locale);
  const about = aboutOf(installed, entry);
  const all = [...known.values()].flatMap((one) => one.installed ?? []);
  return (
    <Box style={s.columns}>
      <Box style={s.main}>
        <ModuleScreenshots paths={screenshotsOf(entry, locale)} />
        <About description={words.description} />
        <ModuleNews notes={newsOf(module, locale)} />
        <DetailPlaces installed={installed} entry={entry} all={all} catalog={catalog} />
        <RelatedModules
          relations={relationsOf(module, known)}
          held={installed !== undefined}
          onOpen={onOpen}
        />
        {entry ? <ModuleVersions module={module} {...on} /> : null}
        {useStepAtLeast('lg') ? (
          <ModuleInfo module={module} about={about} catalog={catalog} />
        ) : null}
      </Box>
      <Side view={view} name={words.name} about={about} />
    </Box>
  );
}

const s = styles({
  columns: { gap: 32, align: 'flex-start', '@lg': { row: true } },
  main: { gap: 32, w: '100%', minW: 0, '@lg': { flex: 1, w: 'auto' } },
  side: { gap: 28, w: '100%', '@lg': { w: 340, shrink: 0 } },
});
