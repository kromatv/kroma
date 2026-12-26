import type { StoreRegistry, StoreRegistryPreview } from '@kromatv/client/modules';
import { useAsyncAction } from '@kromatv/module-sdk';
import { useState } from 'react';
import { hostOf } from '#admin/features/modules/registry-host';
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

function draftOf({ name, address }: Typed): RegistryDraft {
  const url = address.trim();
  return { name: name.trim() || hostOf(url), url };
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
 *  official one left empty goes back to the address it comes with. */
export function useRegistryForm(registry: StoreRegistry | null) {
  const saved = typedIn(registry);
  const [typed, setTyped] = useState<Typed>(saved);
  const draft = draftOf(typed);
  const reading = useCheck(draft.url);
  const accepted = isAccepted(draft.url, registry);
  const moved = draft.url !== saved.address;
  return {
    typed,
    write: (part: Partial<Typed>) => setTyped({ ...typed, ...part }),
    draft,
    reading,
    accepted,
    refused: moved && draft.url !== '' && !accepted,
    read: isKnown(draft.url, registry) || reading.result?.ok === true,
    changed: moved || typed.name.trim() !== saved.name,
  };
}

export type RegistryForm = ReturnType<typeof useRegistryForm>;
