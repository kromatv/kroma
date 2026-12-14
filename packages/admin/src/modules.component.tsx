import type { StoreModule } from '@kromatv/client/modules';
import type { MessageKey } from '@kromatv/i18n';
import { Denied, useCap } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Button, PageHeader, Row, Text } from '@kromatv/ui/kit';
import { type ReactElement, useMemo, useState } from 'react';
import { useAdminPlatform } from '#admin/admin-platform';
import { ChoiceBar } from '#admin/choice-bar.component';
import { canUpdate } from '#admin/module-api';
import { useModuleData } from '#admin/module-data.hook';
import { InstalledList } from '#admin/module-installed.component';
import type { ActiveModule } from '#admin/module-ops';
import { useModuleOps } from '#admin/module-ops-provider.component';
import { PlacesList } from '#admin/module-places-list.component';
import { PointsList } from '#admin/module-points-list.component';
import { RegistriesDrawer } from '#admin/module-registries.component';
import { StoreGrid } from '#admin/module-store.component';
import { UpdatesList } from '#admin/module-updates.component';
import { ConsoleSearch } from '#admin/table-console';
import { useBundleUpload, useModuleUpdates } from '#admin/use-module-store.hook';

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

function ModulesHeader({ refreshAll }: Readonly<{ refreshAll: () => Promise<void> }>) {
  const t = useT();
  const upload = useBundleUpload(refreshAll);
  const registries = async () => {
    if (await RegistriesDrawer.call({})) {
      void refreshAll();
    }
  };
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.modulesTitle')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.modulesSub')}</PageHeader.Subtitle>
        <PageHeader.Actions>
          <Button
            variant="glass"
            label={t('admin.modulesRegistries')}
            icon="world"
            onPress={() => void registries()}
          />
          <Button
            variant="glass"
            label={t('admin.modulesUpload')}
            icon="upload"
            onPress={upload.upload}
            loading={upload.busy}
          />
        </PageHeader.Actions>
      </PageHeader.Root>
      {upload.error ? (
        <Text variant="meta" color="danger" mt={12}>
          {upload.error}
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

function ModulesBody() {
  const t = useT();
  const [tab, setTab] = useState<ModulesTab>('discover');
  const [query, setQuery] = useState('');
  const context = useTabContext(query);
  const counts = {
    installed: context.data.modules?.length ?? 0,
    updates: context.updates.length > 0 ? context.updates.length : undefined,
  };
  return (
    <>
      <ModulesHeader refreshAll={context.data.refreshAll} />
      <Row wrap between gap={12} mt={24}>
        <ChoiceBar
          label={t('admin.modulesTitle')}
          value={tab}
          options={MODULES_TABS}
          labels={LABEL}
          counts={counts}
          onChange={setTab}
        />
        {SEARCHABLE.has(tab) ? (
          <ConsoleSearch value={query} onChange={setQuery} placeholder={t('admin.modulesSearch')} />
        ) : null}
      </Row>
      <Box mt={20}>{BODY[tab](context)}</Box>
    </>
  );
}

/** The modules of the server: the catalog its registries offer, those it holds,
 *  the places they fill in the apps, the points they answer and call, and the
 *  updates waiting, with the registries and a `.kmod` upload in the header. */
export function ModulesScreen() {
  return useCap('settings.manage') ? <ModulesBody /> : <Denied />;
}
