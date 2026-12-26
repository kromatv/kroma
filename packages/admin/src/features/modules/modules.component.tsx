import type { StoreModule } from '@kromatv/client/modules';
import type { MessageKey } from '@kromatv/i18n';
import { Denied, useCap } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Row } from '@kromatv/ui/kit';
import { type ReactElement, useMemo, useState } from 'react';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import { TabBar } from '#admin/shared/console/choice-bar.component';
import { ConsoleHeader } from '#admin/shared/console/console-header.component';
import { canUpdate } from '#admin/shared/module-api/module-api';
import { useModuleData } from '#admin/features/modules/module-data.hook';
import { FeaturesList } from '#admin/features/modules/module-features.component';
import { ImportModuleModal } from '#admin/features/modules/module-import.component';
import { InstalledList } from '#admin/features/modules/module-installed.component';
import type { ActiveModule } from '#admin/features/modules/module-ops';
import { useModuleOps } from '#admin/features/modules/module-ops-provider.component';
import { PlacesList } from '#admin/features/modules/module-places-list.component';
import { PageActions } from '#admin/shared/console/page-actions.component';
import { RegistriesList } from '#admin/features/modules/module-registries.component';
import { type KnownModule, knownModules } from '#admin/features/modules/module-relations';
import { StoreFront } from '#admin/features/modules/module-store.component';
import { Updates } from '#admin/features/modules/module-updates.component';
import { ConsoleSearch } from '#admin/shared/console/table-console';
import { useModuleUpdates } from '#admin/features/modules/use-module-store.hook';
import { Polled } from '#admin/shared/page/poll-status.component';

const MODULES_TABS = ['discover', 'installed', 'places', 'features', 'registries'] as const;

type ModulesTab = (typeof MODULES_TABS)[number];

const LABEL: Record<ModulesTab, MessageKey> = {
  discover: 'admin.modulesTabDiscover',
  installed: 'admin.modulesTabInstalled',
  places: 'admin.modulePlaces.tab',
  features: 'admin.moduleStore.features',
  registries: 'admin.modulesRegistries',
};

const SEARCHABLE: ReadonlySet<ModulesTab> = new Set<ModulesTab>(['discover', 'installed']);

interface TabContext {
  data: ReturnType<typeof useModuleData>;
  known: ReadonlyMap<string, KnownModule>;
  query: string;
  active: Map<string, ActiveModule>;
  updates: StoreModule[];
  store: ReturnType<typeof useModuleUpdates>;
  openDetail: (id: string) => void;
  openTab: (tab: ModulesTab) => void;
}

function WaitingUpdates({ updates, known, active, store, openDetail }: Readonly<TabContext>) {
  return (
    <Updates
      updates={updates}
      known={known}
      active={active}
      busy={store.busy}
      error={store.error}
      onUpdateAll={store.updateAll}
      onUpdate={store.updateOne}
      onOpen={openDetail}
    />
  );
}

const BODY: Record<ModulesTab, (tab: TabContext) => ReactElement> = {
  discover: ({ data, query, active, updates, store, openDetail, openTab }) => (
    <StoreFront
      catalog={data.catalog}
      query={query}
      active={active}
      updates={updates.length}
      onOpen={openDetail}
      onInstall={(id) => void store.install(id)}
      onUpdate={store.updateOne}
      onUpdates={() => openTab('installed')}
    />
  ),
  installed: (tab) => (
    <InstalledList
      modules={tab.data.modules}
      catalog={tab.data.catalog}
      query={tab.query}
      updates={<WaitingUpdates {...tab} />}
      onOpen={tab.openDetail}
      onChanged={() => void tab.data.refreshAll()}
    />
  ),
  places: ({ data }) => <PlacesList modules={data.modules} />,
  features: ({ data, known, active, store, openDetail }) => (
    <FeaturesList
      modules={data.modules ?? []}
      known={known}
      active={active}
      onOpen={openDetail}
      onInstall={(id) => void store.install(id)}
    />
  ),
  registries: ({ data }) =>
    data.catalog ? <RegistriesList catalog={data.catalog} refresh={data.refreshAll} /> : <Box />,
};

const READ: Record<ModulesTab, keyof TabContext['data']['reads']> = {
  discover: 'catalog',
  installed: 'modules',
  places: 'modules',
  features: 'catalog',
  registries: 'catalog',
};

function TabBody({ tab, context }: Readonly<{ tab: ModulesTab; context: TabContext }>) {
  const waiting = tab === 'discover' ? BODY.discover(context) : null;
  return (
    <Polled<unknown> poll={context.data.reads[READ[tab]]} waiting={waiting}>
      {() => BODY[tab](context)}
    </Polled>
  );
}

function ModulesHeader() {
  const t = useT();
  const upload = {
    label: t('admin.modulesUpload'),
    icon: 'package-import',
    onPress: () => void ImportModuleModal.call(),
  } as const;
  return (
    <ConsoleHeader
      title={t('admin.modulesTitle')}
      subtitle={t('admin.modulesSub')}
      aside={<PageActions more={[upload]} />}
    />
  );
}

function useTabContext(query: string, openTab: (tab: ModulesTab) => void): TabContext {
  const { open } = useAdminPlatform();
  const data = useModuleData();
  const known = useMemo(
    () => knownModules(data.modules ?? [], data.catalog?.modules ?? []),
    [data.modules, data.catalog],
  );
  const { activeByModule } = useModuleOps();
  const updates = useMemo(() => (data.catalog?.modules ?? []).filter(canUpdate), [data.catalog]);
  const store = useModuleUpdates(updates, data.refreshAll);
  const openDetail = (id: string) => open({ to: '/admin/modules/$id', params: { id } });
  return { data, known, query, active: activeByModule, updates, store, openDetail, openTab };
}

function ModulesBody() {
  const t = useT();
  const [tab, setTab] = useState<ModulesTab>('discover');
  const [query, setQuery] = useState('');
  const context = useTabContext(query, setTab);
  const counts = { installed: context.data.modules?.length ?? 0 };
  const search = SEARCHABLE.has(tab) ? (
    <ConsoleSearch value={query} onChange={setQuery} placeholder={t('admin.modulesSearch')} />
  ) : null;
  return (
    <>
      <ModulesHeader />
      <Row wrap between gap={12} mt={24}>
        <TabBar
          label={t('admin.modulesTitle')}
          value={tab}
          options={MODULES_TABS}
          labels={LABEL}
          counts={counts}
          onChange={setTab}
        />
        {search}
      </Row>
      <Box mt={20}>
        <TabBody tab={tab} context={context} />
      </Box>
    </>
  );
}

/** The modules of the server: the catalog its registries offer, those it holds,
 *  with their updates, the places they fill in the apps, what they let KROMA
 *  do and the registries they come from, with the import of a `.kmod` in the
 *  header. */
export function ModulesScreen() {
  return useCap('settings.manage') ? <ModulesBody /> : <Denied />;
}
