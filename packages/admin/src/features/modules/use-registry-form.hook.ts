import type { StoreRegistry, StoreRegistryPreview } from '@kromatv/client/modules';
import { useAsyncAction } from '@kromatv/module-sdk';
import { useState } from 'react';
import { registryName } from '#admin/features/modules/registry-host';
import type { RegistryDraft } from '#admin/features/modules/use-registries.hook';
import { message } from '#admin/shared/module-api/module-api';
import { useModuleApi } from '#admin/shared/module-api/use-module-api.hook';

const HTTPS = /^https:\/\/\S+$/;

interface Typed {
  name: string;
  address: string;
}

const BLANK: Typed = { name: '', address: '' };

interface Checked {
  url: string;
  result: StoreRegistryPreview;
}

type Found = Pick<StoreRegistryPreview, 'url' | 'repository' | 'signer'>;

const NOTHING: Found = { repository: false };

function draftOf({ name, address }: Typed, found: Found | null): RegistryDraft {
  const { url, repository, signer } = found ?? NOTHING;
  const kept = url ?? address.trim();
  return {
    name: name.trim() || registryName({ url: kept, repository }),
    url: kept,
    signer: signer ?? undefined,
  };
}

function isAccepted(url: string, registry: StoreRegistry | null): boolean {
  return HTTPS.test(url) || (url === '' && registry?.official === true);
}

function isKnown(url: string, registry: StoreRegistry | null): boolean {
  return registry !== null && (url === '' || url === registry.url);
}

const typedIn = (registry: StoreRegistry | null): Typed =>
  registry ? { name: registry.name, address: registry.url } : BLANK;

function useCheck(url: string) {
  const { previewRegistry } = useModuleApi();
  const [checked, setChecked] = useState<Checked | null>(null);
  const { busy, error, run } = useAsyncAction();
  const check = () =>
    void run(async () => setChecked({ url, result: await previewRegistry(url) }), message);
  return { busy, error, check, result: checked?.url === url ? checked.result : null };
}

/** What is typed in the form of `registry`, a new one when null. An address is
 *  `read` once the registry there answered, or when it is the one in use; the
 *  official one left empty goes back to the address it comes with. The `draft`
 *  carries the address that answered and the key its modules are signed by. */
export function useRegistryForm(registry: StoreRegistry | null) {
  const saved = typedIn(registry);
  const [typed, setTyped] = useState<Typed>(saved);
  const address = typed.address.trim();
  const reading = useCheck(address);
  const accepted = isAccepted(address, registry);
  const moved = address !== saved.address;
  return {
    typed,
    write: (part: Partial<Typed>) => setTyped({ ...typed, ...part }),
    draft: draftOf(typed, moved ? reading.result : registry),
    reading,
    accepted,
    refused: moved && address !== '' && !accepted,
    read: isKnown(address, registry) || reading.result?.ok === true,
    changed: moved || typed.name.trim() !== saved.name,
  };
}

export type RegistryForm = ReturnType<typeof useRegistryForm>;
