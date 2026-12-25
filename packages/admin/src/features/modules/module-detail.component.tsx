import type { StoreCatalog, StoreModule } from '@kromatv/client/modules';
import { moduleWords } from '@kromatv/core';
import { Denied, useCap } from '@kromatv/module-sdk';
import { useLocale, useT } from '@kromatv/ui';
import { Box, PageHeader, Skeleton, Surface, styles } from '@kromatv/ui/kit';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import { GonePage } from '#admin/shared/page/gone-page.component';
import { type AdminModule, canUpdate } from '#admin/shared/module-api/module-api';
import { useModuleData, useModuleToggle } from '#admin/features/modules/module-data.hook';
import {
  ModuleActions,
  UninstallConfirm,
} from '#admin/features/modules/module-detail-actions.component';
import {
  Addons,
  DepsSection,
  Meta,
  ModuleSettings,
  OpProgress,
} from '#admin/features/modules/module-detail-sections.component';
import { IdentityCard, Problems } from '#admin/features/modules/module-identity-card.component';
import { identityOf, metaRowsFor } from '#admin/features/modules/module-identity';
import { InstallModal } from '#admin/features/modules/module-install.component';
import { ModuleLogs } from '#admin/features/modules/module-logs.component';
import { ModuleNetwork } from '#admin/features/modules/module-network.component';
import type { ActiveModule } from '#admin/features/modules/module-ops';
import { useModuleOps } from '#admin/features/modules/module-ops-provider.component';
import { SecurityCard } from '#admin/features/modules/module-permissions-card.component';
import { permissionSourceOf } from '#admin/features/modules/module-permission-source';
import { DetailPlaces } from '#admin/shared/module-permissions/module-places-section.component';
import { RestartCallout } from '#admin/features/modules/module-restart-callout.component';
import { useBackLink } from '#admin/shared/platform/use-back-link.hook';
import { isWithdrawn } from '#admin/features/modules/module-withdrawn';
import { useModuleRestart } from '#admin/features/modules/use-module-restart.hook';
import { useModuleUninstall } from '#admin/features/modules/use-module-uninstall.hook';
import { PollStatus } from '#admin/shared/page/poll-status.component';

const LIST = { to: '/admin/modules' } as const;

interface ModuleView {
  id: string;
  all: AdminModule[];
  installed: AdminModule | undefined;
  entry: StoreModule | undefined;
  catalog: StoreCatalog | null;
}

function moduleView(
  id: string,
  modules: AdminModule[] | null,
  catalog: StoreCatalog | null,
): ModuleView {
  const all = modules ?? [];
  return {
    id,
    all,
    installed: all.find((m) => m.id === id),
    entry: catalog?.modules.find((m) => m.id === id),
    catalog,
  };
}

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
  const install = async () => {
    if (await InstallModal.call({ id })) {
      refresh();
    }
  };
  return { data, removal, toggler, restart, install };
}

type ModuleLife = ReturnType<typeof useModuleLife>;

function Header({
  view,
  name,
  life,
  op,
}: Readonly<{ view: ModuleView; name: string; life: ModuleLife; op: ActiveModule | undefined }>) {
  const t = useT();
  const back = useBackLink({ ...LIST, label: t('admin.modulesTitle') });
  return (
    <PageHeader.Root>
      {back}
      <PageHeader.Title>{name}</PageHeader.Title>
      <PageHeader.Subtitle>{view.id}</PageHeader.Subtitle>
      <PageHeader.Actions>
        {op ? null : (
          <ModuleActions
            installed={view.installed}
            entry={view.entry}
            name={name}
            update={canUpdate(view.entry)}
            toggler={life.toggler}
            onUninstall={life.removal.ask}
            onInstall={() => void life.install()}
          />
        )}
      </PageHeader.Actions>
    </PageHeader.Root>
  );
}

function Busy({
  name,
  life,
  op,
}: Readonly<{ name: string; life: ModuleLife; op: ActiveModule | undefined }>) {
  const { removal } = life;
  if (op) {
    return <OpProgress op={op} />;
  }
  if (!removal.asking) {
    return null;
  }
  return (
    <UninstallConfirm
      name={name}
      dependents={removal.dependents}
      busy={removal.busy}
      onCancel={removal.cancel}
      onConfirm={() => void removal.confirm()}
    />
  );
}

function Restart({ view, life }: Readonly<{ view: ModuleView; life: ModuleLife }>) {
  const { installed } = view;
  if (!installed?.enabled || !installed.hasSidecar) {
    return null;
  }
  return <RestartCallout module={installed} restart={life.restart} />;
}

function InstalledSections({ installed }: Readonly<{ installed: AdminModule | undefined }>) {
  if (!installed) {
    return null;
  }
  return (
    <>
      <ModuleSettings module={installed} />
      <ModuleNetwork id={installed.id} />
      <ModuleLogs id={installed.id} />
    </>
  );
}

function Details({ view, life }: Readonly<{ view: ModuleView; life: ModuleLife }>) {
  const t = useT();
  const { installed, entry, all, catalog } = view;
  const { version } = identityOf(view.id, installed, entry);
  const update = canUpdate(entry);
  return (
    <Surface elevated radius="xl" pad="lg" gap={24}>
      <Problems
        failure={life.removal.error ?? life.toggler.error}
        entry={entry}
        withdrawn={isWithdrawn(installed, catalog)}
      />
      <Meta rows={metaRowsFor(t, { installed, entry, update, version })} />
      <Restart view={view} life={life} />
      <DepsSection installed={installed} entry={entry} all={all} />
      <DetailPlaces installed={installed} entry={entry} all={all} catalog={catalog} />
      <Addons id={view.id} catalog={catalog} />
      <InstalledSections installed={installed} />
    </Surface>
  );
}

const s = styles({
  columns: { gap: 16, align: 'flex-start', '@lg': { row: true } },
  side: { w: '100%', shrink: 0, gap: 16, '@lg': { w: 320 } },
  main: { flex: true, minW: 0, w: '100%', '@lg': { w: 'auto' } },
});

function ModulePage({ view, life }: Readonly<{ view: ModuleView; life: ModuleLife }>) {
  const locale = useLocale();
  const op = useModuleOps().activeByModule.get(view.id);
  const identity = identityOf(view.id, view.installed, view.entry);
  const { name, description } = moduleWords(identity, locale);
  return (
    <Box gap={24}>
      <Header view={view} name={name} life={life} op={op} />
      <Busy name={name} life={life} op={op} />
      <Box style={s.columns}>
        <Box style={s.side}>
          <IdentityCard
            id={view.id}
            installed={view.installed}
            entry={view.entry}
            update={canUpdate(view.entry)}
            description={description}
          />
          <SecurityCard id={view.id} name={name} source={permissionSourceOf(view)} />
        </Box>
        <Box style={s.main}>
          <Details view={view} life={life} />
        </Box>
      </Box>
    </Box>
  );
}

function DetailSkeleton() {
  return (
    <Box gap={16} aria-busy>
      <Skeleton w={280} h={28} radius="sm" />
      <Box style={s.columns}>
        <Box style={s.side}>
          <Skeleton w="100%" h={200} radius="xl" />
        </Box>
        <Box style={s.main}>
          <Skeleton w="100%" h={320} radius="xl" />
        </Box>
      </Box>
    </Box>
  );
}

function ModuleDetailBody({ id }: Readonly<{ id: string }>) {
  const life = useModuleLife(id);
  const { modules, catalog, reads } = life.data;
  const view = moduleView(id, modules, catalog);
  if (view.installed || view.entry) {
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

/** One module's page: what it is, its state and the actions that change it,
 *  what it may do, what it depends on and adds, and, once the server holds it,
 *  its settings, its connections and its latest log lines. */
export function ModuleDetailScreen({ id }: Readonly<{ id: string }>) {
  return useCap('settings.manage') ? <ModuleDetailBody id={id} /> : <Denied />;
}
