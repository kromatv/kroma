import type { StoreModule } from '@kromatv/client/modules';
import type { MessageKey } from '@kromatv/i18n';
import { Denied, useCap } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Row, Text, useBreakpoint } from '@kromatv/ui/kit';
import { type ReactElement, useMemo, useState } from 'react';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import { TabBar } from '#admin/shared/console/choice-bar.component';
import { ConsoleHeader } from '#admin/shared/console/console-header.component';
import { canUpdate } from '#admin/shared/module-api/module-api';
import { useModuleData } from '#admin/features/modules/module-data.hook';
import { InstalledList } from '#admin/features/modules/module-installed.component';
import type { ActiveModule } from '#admin/features/modules/module-ops';
import { useModuleOps } from '#admin/features/modules/module-ops-provider.component';
import { PlacesList } from '#admin/features/modules/module-places-list.component';
import { type PageAction, PageActions } from '#admin/shared/console/page-actions.component';
import { PointsList } from '#admin/features/modules/module-points-list.component';
import { RegistriesDrawer } from '#admin/features/modules/module-registries.component';
import { StoreGrid } from '#admin/features/modules/module-store.component';
import { UpdatesList } from '#admin/features/modules/module-updates.component';
import { ConsoleSearch } from '#admin/shared/console/table-console';
import { useBundleUpload, useModuleUpdates } from '#admin/features/modules/use-module-store.hook';
import { Polled } from '#admin/shared/page/poll-status.component';

const MODULES_TABS = ['discover', 'installed', 'places', 'points', 'updates'] as const;

type ModulesTab = (typeof MODULES_TABS)[number];

const LABEL: Record<ModulesTab, MessageKey> = {
  discover: 'admin.modulesTabDiscover',
  installed: 'admin.modulesTabInstalled',
  places: 'admin.modulePlaces.tab',
  points: 'admin.modulesTabPoints',
  updates: 'admin.modulesTabUpdates',
};

const SEARCHABLE: ReadonlySet<ModulesTab> = new Set<ModulesTab>([
  'discover',
  'installed',
  'points',
]);

interface TabContext {
  data: ReturnType<typeof useModuleData>;
  query: string;
  active: Map<string, ActiveModule>;
  updates: StoreModule[];
  store: ReturnType<typeof useModuleUpdates>;
  openDetail: (id: string) => void;
}

const BODY: Record<ModulesTab, (tab: TabContext) => ReactElement> = {
  discover: ({ data, query, active, store, openDetail }) => (
    <StoreGrid
      catalog={data.catalog}
      query={query}
      active={active}
      onOpen={openDetail}
      onInstall={(id) => void store.install(id)}
      onUpdate={store.updateOne}
    />
  ),
  installed: ({ data, query, openDetail }) => (
    <InstalledList
      modules={data.modules}
      catalog={data.catalog}
      query={query}
      onOpen={openDetail}
      onChanged={() => void data.refreshAll()}
    />
  ),
  places: ({ data }) => <PlacesList modules={data.modules} />,
  points: ({ data, query }) => <PointsList modules={data.modules} query={query} />,
  updates: ({ updates, active, store, openDetail }) => (
    <UpdatesList
      updates={updates}
      active={active}
      busy={store.busy}
      error={store.error}
      onUpdateAll={store.updateAll}
      onUpdate={store.updateOne}
      onOpen={openDetail}
    />
  ),
};

const READ: Record<ModulesTab, keyof TabContext['data']['reads']> = {
  discover: 'catalog',
  installed: 'modules',
  places: 'modules',
  points: 'modules',
  updates: 'catalog',
};

function TabBody({ tab, context }: Readonly<{ tab: ModulesTab; context: TabContext }>) {
  const waiting = tab === 'discover' ? BODY.discover(context) : null;
  return (
    <Polled<unknown> poll={context.data.reads[READ[tab]]} waiting={waiting}>
      {() => BODY[tab](context)}
    </Polled>
  );
}

function useModuleActions(refreshAll: () => Promise<void>) {
  const t = useT();
  const upload = useBundleUpload(refreshAll);
  const registries = async () => {
    if (await RegistriesDrawer.call({})) {
      void refreshAll();
    }
  };
  const actions: PageAction[] = [
    { label: t('admin.modulesRegistries'), icon: 'world', onPress: () => void registries() },
    {
      label: t('admin.modulesUpload'),
      icon: 'upload',
      onPress: upload.upload,
      loading: upload.busy,
    },
  ];
  return { actions, error: upload.error };
}

function ModulesHeader({ actions, error }: Readonly<ReturnType<typeof useModuleActions>>) {
  const t = useT();
  const phone = useBreakpoint() === 'base';
  return (
    <>
      <ConsoleHeader
        title={t('admin.modulesTitle')}
        subtitle={t('admin.modulesSub')}
        aside={phone ? null : <PageActions more={actions} />}
      />
      {error ? (
        <Text variant="meta" color="danger" mt={12}>
          {error}
        </Text>
      ) : null}
    </>
  );
}

function useTabContext(query: string): TabContext {
  const { open } = useAdminPlatform();
  const data = useModuleData();
  const { activeByModule } = useModuleOps();
  const updates = useMemo(() => (data.catalog?.modules ?? []).filter(canUpdate), [data.catalog]);
  const store = useModuleUpdates(updates, data.refreshAll);
  const openDetail = (id: string) => open({ to: '/admin/modules/$id', params: { id } });
  return { data, query, active: activeByModule, updates, store, openDetail };
}

interface ModulesTabsProps {
  tab: ModulesTab;
  onTab: (tab: ModulesTab) => void;
  counts: Partial<Record<ModulesTab, number>>;
  actions: readonly PageAction[];
}

function ModulesTabs({ tab, onTab, counts, actions }: Readonly<ModulesTabsProps>) {
  const t = useT();
  const bar = (
    <TabBar
      label={t('admin.modulesTitle')}
      value={tab}
      options={MODULES_TABS}
      labels={LABEL}
      counts={counts}
      onChange={onTab}
    />
  );
  if (useBreakpoint() !== 'base') {
    return bar;
  }
  return (
    <Row gap={12} align="center" w="100%">
      <Box flex minW={0} align="flex-start">
        {bar}
      </Box>
      <PageActions more={actions} />
    </Row>
  );
}

function ModulesBody() {
  const t = useT();
  const [tab, setTab] = useState<ModulesTab>('discover');
  const [query, setQuery] = useState('');
  const context = useTabContext(query);
  const header = useModuleActions(context.data.refreshAll);
  const counts = {
    installed: context.data.modules?.length ?? 0,
    updates: context.updates.length > 0 ? context.updates.length : undefined,
  };
  const search = SEARCHABLE.has(tab) ? (
    <ConsoleSearch value={query} onChange={setQuery} placeholder={t('admin.modulesSearch')} />
  ) : null;
  return (
    <>
      <ModulesHeader {...header} />
      <Row wrap between gap={12} mt={24}>
        <ModulesTabs tab={tab} onTab={setTab} counts={counts} actions={header.actions} />
        {search}
      </Row>
      <Box mt={20}>
        <TabBody tab={tab} context={context} />
      </Box>
    </>
  );
}

/** The modules of the server: the catalog its registries offer, those it holds,
 *  the places they fill in the apps, the points they answer and call, and the
 *  updates waiting, with the registries and a `.kmod` upload in the header. */
export function ModulesScreen() {
  return useCap('settings.manage') ? <ModulesBody /> : <Denied />;
}
