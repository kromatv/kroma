import type { StoreRegistry } from '@kromatv/client/modules';
import { useAsyncAction, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Button, Drawer, Row, Text } from '@kromatv/ui/kit';
import { useRef, useState } from 'react';
import { createCallable } from 'react-call';
import { message } from '#admin/shared/module-api/module-api';
import { AddRegistry } from '#admin/features/modules/module-registry-add.component';
import { CommunityRow } from '#admin/features/modules/module-registry-community.component';
import {
  type ExtraRegistry,
  ExtraRow,
  OfficialRow,
} from '#admin/features/modules/module-registry-rows.component';
import { Polled } from '#admin/shared/page/poll-status.component';
import { useModuleApi } from '#admin/shared/module-api/use-module-api.hook';

const CATALOG_POLL_MS = 300000;

interface DraftRegistry extends ExtraRegistry {
  key: string;
}

function PinnedRows({
  registries,
  onSaved,
}: Readonly<{ registries: readonly StoreRegistry[]; onSaved: () => void }>) {
  const official = registries.find((r) => r.official);
  const community = registries.find((r) => r.community);
  return (
    <>
      {official ? <OfficialRow status={official} onSaved={onSaved} /> : null}
      {community ? <CommunityRow status={community} onSaved={onSaved} /> : null}
    </>
  );
}

function statusOf(registry: ExtraRegistry, saved: StoreRegistry | undefined): StoreRegistry {
  return saved ?? { ...registry, official: false, community: false, moduleCount: 0, shadowed: [] };
}

function useRegistries() {
  const moduleApi = useModuleApi();
  const { reload, ...poll } = usePoll(
    ['admin', 'store', 'catalog'],
    moduleApi.fetchStoreCatalog,
    CATALOG_POLL_MS,
  );
  const changed = useRef(false);
  const saved = () => {
    changed.current = true;
    void reload();
  };
  const save = async (extras: readonly DraftRegistry[]) => {
    const moduleRegistries = extras.map(({ name, url, enabled }) => ({ name, url, enabled }));
    await moduleApi.adminApi('/settings', {
      method: 'PUT',
      body: JSON.stringify({ moduleRegistries }),
    });
    changed.current = true;
    await reload();
  };
  return { poll, changed, saved, save };
}

type Registries = ReturnType<typeof useRegistries>;

interface RegistryListProps extends Pick<Registries, 'saved' | 'save'> {
  registries: readonly StoreRegistry[];
}

function useDraft({ registries, save }: Pick<RegistryListProps, 'registries' | 'save'>) {
  const [draft, setDraft] = useState<DraftRegistry[] | null>(null);
  const nextKey = useRef(0);
  const { busy, error, run } = useAsyncAction();
  const extras = registries.filter((r) => !r.official && !r.community);
  const list = draft ?? extras.map(({ name, url, enabled }) => ({ name, url, enabled, key: url }));
  const commit = (next: DraftRegistry[]) => {
    setDraft(next);
    void run(async () => {
      await save(next);
      setDraft(null);
    }, message);
  };
  const keyed = (registry: ExtraRegistry) => ({ ...registry, key: `added-${nextKey.current++}` });
  return {
    list,
    editing: draft !== null,
    busy,
    error,
    savedAs: (url: string) => extras.find((r) => r.url === url),
    change: (key: string, next: ExtraRegistry) =>
      setDraft(list.map((r) => (r.key === key ? { ...next, key } : r))),
    remove: (key: string) => commit(list.filter((r) => r.key !== key)),
    add: (registry: ExtraRegistry) => commit([...list, keyed(registry)]),
    commit: () => commit(list),
    cancel: () => setDraft(null),
  };
}

type Draft = ReturnType<typeof useDraft>;

function DraftButtons({ draft }: Readonly<{ draft: Draft }>) {
  const t = useT();
  if (!draft.editing) {
    return null;
  }
  return (
    <Row gap={8}>
      <Button
        variant="primary"
        size="sm"
        label={t('common.save')}
        onPress={draft.commit}
        loading={draft.busy}
      />
      <Button
        variant="ghost"
        size="sm"
        label={t('common.cancel')}
        onPress={draft.cancel}
        disabled={draft.busy}
      />
    </Row>
  );
}

function RegistryList({ registries, saved, save }: Readonly<RegistryListProps>) {
  const draft = useDraft({ registries, save });
  return (
    <>
      {draft.error ? (
        <Text variant="meta" color="danger">
          {draft.error}
        </Text>
      ) : null}
      <PinnedRows registries={registries} onSaved={saved} />
      {draft.list.map(({ key, ...registry }) => (
        <ExtraRow
          key={key}
          registry={registry}
          status={statusOf(registry, draft.savedAs(registry.url))}
          busy={draft.busy}
          onChange={(next) => draft.change(key, next)}
          onRemove={() => draft.remove(key)}
        />
      ))}
      <DraftButtons draft={draft} />
      <AddRegistry busy={draft.busy} onAdd={draft.add} />
    </>
  );
}

function DrawerTitle() {
  const t = useT();
  return (
    <Row between>
      <Box>
        <Text variant="h2" accessibilityRole="header">
          {t('admin.registriesTitle')}
        </Text>
        <Text variant="meta" color="textMuted" mt={2}>
          {t('admin.registriesSub')}
        </Text>
      </Box>
      <Drawer.Close />
    </Row>
  );
}

/** The registries modules install from: the pinned official catalog, the
 *  community one, and those the operator adds, each with what it serves.
 *  Resolves true when anything was saved, so the caller refreshes. */
export const RegistriesDrawer = createCallable<Record<string, never>, boolean>(({ call }) => {
  const t = useT();
  const { poll, changed, saved, save } = useRegistries();
  return (
    <Drawer.Root
      open={!call.ended}
      onClose={() => call.end(changed.current)}
      title={t('admin.registriesTitle')}
      width="md"
    >
      <Drawer.Header>
        <DrawerTitle />
      </Drawer.Header>
      <Drawer.Panel>
        <Box gap={12}>
          <Polled poll={poll} rows={4}>
            {({ registries }) => <RegistryList registries={registries} saved={saved} save={save} />}
          </Polled>
        </Box>
      </Drawer.Panel>
    </Drawer.Root>
  );
}, 400);
