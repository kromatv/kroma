import type { StoreRegistry, StoreRegistryPreview } from '@kromatv/client/modules';
import type { MessageKey } from '@kromatv/i18n';
import { useAsyncAction } from '@kromatv/module-sdk';
import { useState } from 'react';
import { registryName } from '#admin/features/modules/registry-host';
import type { Registries, RegistryDraft } from '#admin/features/modules/use-registries.hook';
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

interface Kept {
  address: string;
  url: string;
  registry: StoreRegistry | null;
}

function problemWith(
  { address, url, registry }: Kept,
  addresses: readonly string[],
): MessageKey | null {
  if (url !== registry?.url && addresses.includes(url)) {
    return 'admin.registriesListed';
  }
  return isAccepted(address, registry) ? null : 'admin.registriesHttps';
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
 *  carries the address that answered and the key its modules are signed by.
 *  One of `addresses` is refused: the server reads each only once. */
export function useRegistryForm(
  registry: StoreRegistry | null,
  { addresses }: Pick<Registries, 'addresses'>,
) {
  const saved = typedIn(registry);
  const [typed, setTyped] = useState<Typed>(saved);
  const address = typed.address.trim();
  const reading = useCheck(address);
  const moved = address !== saved.address;
  const draft = draftOf(typed, moved ? reading.result : registry);
  const problem = problemWith({ address, url: draft.url, registry }, addresses);
  return {
    typed,
    write: (part: Partial<Typed>) => setTyped({ ...typed, ...part }),
    draft,
    reading,
    accepted: problem === null,
    problem: moved && address ? problem : null,
    read: isKnown(address, registry) || reading.result?.ok === true,
    changed: moved || typed.name.trim() !== saved.name,
  };
}

export type RegistryForm = ReturnType<typeof useRegistryForm>;
