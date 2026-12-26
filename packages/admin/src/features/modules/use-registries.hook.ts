import type { StoreRegistry } from '@kromatv/client/modules';
import { useAsyncAction } from '@kromatv/module-sdk';
import { message } from '#admin/shared/module-api/module-api';
import { useModuleApi } from '#admin/shared/module-api/use-module-api.hook';

/** A registry as the operator wrote it: its name and its address. */
export interface RegistryDraft {
  name: string;
  url: string;
}

type Stored = Pick<StoreRegistry, 'name' | 'url' | 'enabled'>;

const isExtra = ({ official, community }: StoreRegistry) => !official && !community;

const storedOf = ({ name, url, enabled }: StoreRegistry): Stored => ({ name, url, enabled });

function useSave(refresh: () => Promise<void>) {
  const { adminApi } = useModuleApi();
  const { busy, error, run } = useAsyncAction();
  const save = async (setting: Record<string, unknown>): Promise<boolean> => {
    let taken = false;
    await run(async () => {
      await adminApi('/settings', { method: 'PUT', body: JSON.stringify(setting) });
      taken = true;
      await refresh();
    }, message);
    return taken;
  };
  return { busy, error, save };
}

/** Changes the registries the server reads, one setting at a time, then reads
 *  them again. Each change resolves true once the server took it. */
export function useRegistries(registries: readonly StoreRegistry[], refresh: () => Promise<void>) {
  const { busy, error, save } = useSave(refresh);
  const extras = registries.filter(isExtra).map(storedOf);
  const saveExtras = (moduleRegistries: readonly Stored[]) => save({ moduleRegistries });
  const change = ({ url }: StoreRegistry, next: Partial<Stored>) =>
    saveExtras(extras.map((extra) => (extra.url === url ? { ...extra, ...next } : extra)));
  return {
    busy,
    error,
    add: (draft: RegistryDraft) => saveExtras([...extras, { ...draft, enabled: true }]),
    edit: (registry: StoreRegistry, draft: RegistryDraft) =>
      registry.official ? save({ moduleRegistryUrl: draft.url }) : change(registry, draft),
    turn: (registry: StoreRegistry, { enabled }: Pick<Stored, 'enabled'>) =>
      registry.community
        ? save({ moduleCommunityRegistry: enabled })
        : change(registry, { enabled }),
    remove: (registry: StoreRegistry) =>
      saveExtras(extras.filter(({ url }) => url !== registry.url)),
  };
}

export type Registries = ReturnType<typeof useRegistries>;
