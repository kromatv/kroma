import {
  createRegistryClient,
  type FetchJson,
  type RegistryEntry,
  trimTrailingSlashes,
} from '@kromatv/registry';
import { z } from 'zod';
import { safeIcon } from './community-icon.ts';

const DESCRIPTOR = '/registry.json';

const RegistryUrl = z
  .url({ protocol: /^https$/ })
  .refine((url) => url.endsWith(DESCRIPTOR) || !/\.json\/?$/.test(url), {
    message: 'a registry root, or its registry.json',
  });

/** One registry on the community list, as its author adds it by pull request. */
export const CommunityEntry = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: z.string().nonempty(),
  author: z.string().nonempty(),
  repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
  url: RegistryUrl,
});
export type CommunityEntry = z.infer<typeof CommunityEntry>;

const unique = (values: readonly string[]) => new Set(values).size === values.length;

/** `apps/modules/community.json`: every id and every URL listed once. */
export const CommunityList = z
  .strictObject({ registries: z.array(CommunityEntry) })
  .refine((list) => unique(list.registries.map((r) => r.id)), { message: 'an id is listed twice' })
  .refine((list) => unique(list.registries.map((r) => registryRoot(r.url))), {
    message: 'a registry is listed twice',
  });
export type CommunityList = z.infer<typeof CommunityList>;

/** One module a community registry serves, as the page lists it. */
export interface CommunityModule {
  id: string;
  name: string;
  version: string;
  summary: string;
  icon: string | null;
}

/** A listed registry that answered, with the modules it serves. */
export interface CommunityRegistry extends CommunityEntry {
  modules: CommunityModule[];
}

/** The root a registry URL names, whether it was given with its descriptor or without. */
export function registryRoot(url: string): string {
  const root = url.endsWith(DESCRIPTOR) ? url.slice(0, -DESCRIPTOR.length) : url;
  return trimTrailingSlashes(root);
}

function moduleOf(entry: RegistryEntry): CommunityModule {
  const summary = entry.tagline ?? entry.description ?? '';
  return {
    id: entry.id,
    name: entry.name,
    version: entry.version,
    summary,
    icon: safeIcon(entry.icon),
  };
}

async function answer(entry: CommunityEntry, fetchJson: FetchJson): Promise<CommunityRegistry> {
  const client = createRegistryClient(registryRoot(entry.url), fetchJson);
  const descriptor = await client.descriptor();
  const index = await client.index();
  if (index.length === 0 || descriptor.modules.length === 0) {
    throw new Error('serves no module');
  }
  return { ...entry, modules: index.map(moduleOf) };
}

/** Every listed registry that answers with documents that parse; one that does
 *  not is skipped and named in `skipped`, so one broken registry never blanks the list. */
export async function loadCommunity(
  list: CommunityList,
  fetchJson: FetchJson,
): Promise<{ registries: CommunityRegistry[]; skipped: string[] }> {
  const settled = await Promise.allSettled(list.registries.map((r) => answer(r, fetchJson)));
  const registries: CommunityRegistry[] = [];
  const skipped: string[] = [];
  settled.forEach((result, i) => {
    if (result.status === 'fulfilled') {
      registries.push(result.value);
    } else {
      skipped.push(`${list.registries[i]?.id}: ${String(result.reason)}`);
    }
  });
  return { registries, skipped };
}
