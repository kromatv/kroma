import { Denied, useCap } from '@kromatv/module-sdk';
import { useLocale, useT } from '@kromatv/ui';
import { Box, PageHeader, Row, Skeleton, styles, Tabs, Text, useTitleInBar } from '@kromatv/ui/kit';
import { aboutOf } from '#admin/features/modules/module-about';
import { useModuleData, useModuleToggle } from '#admin/features/modules/module-data.hook';
import {
  ModuleActions,
  UninstallDialog,
} from '#admin/features/modules/module-detail-actions.component';
import { OpProgress } from '#admin/features/modules/module-detail-sections.component';
import { ModuleHero } from '#admin/features/modules/module-hero.component';
import { wordsOf } from '#admin/features/modules/module-identity';
import { InstallModal } from '#admin/features/modules/module-install.component';
import { ModuleManage } from '#admin/features/modules/module-manage.component';
import { useModuleOps } from '#admin/features/modules/module-ops-provider.component';
import { ModuleOverview } from '#admin/features/modules/module-overview.component';
import { permissionSourceOf } from '#admin/features/modules/module-permission-source';
import { Problems } from '#admin/features/modules/module-problems.component';
import { ModuleStats } from '#admin/features/modules/module-stats.component';
import { type ModuleView, moduleView } from '#admin/features/modules/module-view';
import { isWithdrawn } from '#admin/features/modules/module-withdrawn';
import { useModuleRestart } from '#admin/features/modules/use-module-restart.hook';
import { useModuleUninstall } from '#admin/features/modules/use-module-uninstall.hook';
import { canUpdate } from '#admin/shared/module-api/module-api';
import { GonePage } from '#admin/shared/page/gone-page.component';
import { PollStatus } from '#admin/shared/page/poll-status.component';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import { useBackLink } from '#admin/shared/platform/use-back-link.hook';

const LIST = { to: '/admin/modules' } as const;

function useModuleLife(id: string) {
  const data = useModuleData();
  const { open } = useAdminPlatform();
  const refresh = () => void data.refreshAll();
  const removal = useModuleUninstall(id, {
    refreshAll: data.refreshAll,
    done: () => open(LIST),
  });
  const toggler = useModuleToggle(id, refresh);
  const restart = useModuleRestart(id, refresh);
  const install = async (version?: string) => {
    if (await InstallModal.call({ id, version })) {
      refresh();
    }
  };
  return { data, removal, toggler, restart, install, refresh };
}

type ModuleLife = ReturnType<typeof useModuleLife>;

function WayBack({ name }: Readonly<{ name: string }>) {
  const t = useT();
  const back = useBackLink({ ...LIST, label: t('admin.modulesTitle') });
  if (useTitleInBar()) {
    return (
      <PageHeader.Root>
        <PageHeader.Title>{name}</PageHeader.Title>
      </PageHeader.Root>
    );
  }
  return back ? (
    <Row gap={12} align="center">
      {back}
      <Text variant="label" color="textMuted">
        {t('admin.modulesTitle')}
      </Text>
    </Row>
  ) : null;
}

interface PageProps {
  view: ModuleView;
  life: ModuleLife;
}

function useNames(known: ModuleView['known']) {
  const locale = useLocale();
  return (id: string) => {
    const other = known.get(id);
    return other ? wordsOf(other, locale).name : id;
  };
}

function Removal({ view, life, name }: Readonly<PageProps & { name: string }>) {
  const { removal } = life;
  const nameOf = useNames(view.known);
  return removal.asking ? (
    <UninstallDialog
      name={name}
      dependents={removal.dependents?.map(nameOf) ?? null}
      busy={removal.busy}
      onCancel={removal.cancel}
      onConfirm={() => void removal.confirm()}
    />
  ) : null;
}

function Head({ view, life }: Readonly<PageProps>) {
  const { module } = view;
  const { installed, entry } = module;
  const op = useModuleOps().activeByModule.get(module.id);
  const words = wordsOf(module, useLocale());
  const about = aboutOf(installed, entry);
  return (
    <>
      <WayBack name={words.name} />
      <ModuleHero module={module} words={words} about={about}>
        {op ? (
          <OpProgress op={op} />
        ) : (
          <ModuleActions
            module={module}
            name={words.name}
            update={canUpdate(entry)}
            toggler={life.toggler}
            onUninstall={life.removal.ask}
            onInstall={() => void life.install()}
          />
        )}
      </ModuleHero>
      <Removal view={view} life={life} name={words.name} />
    </>
  );
}

function Overview({ view, life }: Readonly<PageProps>) {
  const { open } = useAdminPlatform();
  const { installed, entry } = view.module;
  return (
    <Box gap={28}>
      <ModuleStats
        about={aboutOf(installed, entry)}
        version={installed?.version ?? entry?.version}
        size={entry?.size}
        access={permissionSourceOf({ installed, entry, catalog: view.catalog })}
      />
      <ModuleOverview
        view={view}
        onOpen={(id) => open({ to: '/admin/modules/$id', params: { id } })}
        onInstall={(version) => void life.install(version)}
        onKept={life.refresh}
      />
    </Box>
  );
}

function Body({ view, life }: Readonly<PageProps>) {
  const t = useT();
  const { installed } = view.module;
  if (!installed) {
    return <Overview view={view} life={life} />;
  }
  return (
    <Tabs.Root label={t('admin.moduleStore.sides')} defaultValue="overview" style={s.sides}>
      <Tabs.List variant="line" style={s.tabs}>
        <Tabs.Item value="overview" icon="info-circle">
          <Tabs.Label>{t('admin.moduleStore.overview')}</Tabs.Label>
        </Tabs.Item>
        <Tabs.Item value="manage" icon="adjustments-horizontal">
          <Tabs.Label>{t('admin.moduleStore.manage')}</Tabs.Label>
        </Tabs.Item>
      </Tabs.List>
      <Tabs.Panel value="overview">
        <Overview view={view} life={life} />
      </Tabs.Panel>
      <Tabs.Panel value="manage">
        <ModuleManage module={installed} restart={life.restart} />
      </Tabs.Panel>
    </Tabs.Root>
  );
}

function ModulePage({ view, life }: Readonly<PageProps>) {
  const { module, catalog } = view;
  return (
    <Box gap={24}>
      <Head view={view} life={life} />
      <Problems
        failure={life.removal.error ?? life.toggler.error}
        module={module}
        unmet={module.installed?.enabled ? (module.installed.unmet ?? []) : []}
        withdrawn={isWithdrawn(module.installed, catalog)}
      />
      <Body view={view} life={life} />
    </Box>
  );
}

function DetailSkeleton() {
  return (
    <Box gap={24} aria-busy>
      <Skeleton w={160} h={28} radius="sm" />
      <Skeleton w="100%" h={184} radius="2xl" />
      <Skeleton w="100%" h={56} radius="lg" />
      <Skeleton w="100%" h={240} radius="xl" />
    </Box>
  );
}

function ModuleDetailBody({ id }: Readonly<{ id: string }>) {
  const life = useModuleLife(id);
  const { modules, catalog, reads } = life.data;
  const view = moduleView(id, modules, catalog);
  if (view) {
    return <ModulePage view={view} life={life} />;
  }
  return modules && catalog ? (
    <GonePage
      title="admin.modulesTitle"
      icon="apps"
      message="error.notFoundTitle"
      back={LIST}
      backLabel="common.back"
    />
  ) : (
    <PollStatus poll={modules ? reads.catalog : reads.modules}>
      <DetailSkeleton />
    </PollStatus>
  );
}

/** One module's page, laid out as a store's: what it is on the colours of its
 *  icon with what can be done to it, the facts that settle an install, what it
 *  does, what it may reach, who made it and where its source is. Once the
 *  server holds it, its settings, its connections and its latest log lines are
 *  under Manage. */
export function ModuleDetailScreen({ id }: Readonly<{ id: string }>) {
  return useCap('settings.manage') ? <ModuleDetailBody key={id} id={id} /> : <Denied />;
}

const s = styles({
  sides: { gap: 24 },
  tabs: {
    self: 'stretch',
    px: 0,
    pb: 0,
    radius: 0,
    borderBottomWidth: 1,
    borderBottomColor: 'border',
  },
});
