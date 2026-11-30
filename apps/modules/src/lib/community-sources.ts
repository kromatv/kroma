import {
  ModuleRecord,
  REGISTRY_API_VERSION,
  RegistryDescriptor,
  type RegistryEntry,
  RegistryIndex,
} from '@kromatv/registry';
import {
  type CommunityEntry,
  type CommunityList,
  descriptorUrl,
  prefixCovers,
} from '#site/lib/community';
import { communityDocument } from '#site/lib/community-document';
import { servedEntry, servedRecord } from '#site/lib/community-filter';
import { report } from '#site/lib/log';

/** What reading the listed registries needs: the ids the official catalog
 *  serves, which no community registry may, and the worker's background hook. */
export interface CommunityReading {
  official: ReadonlySet<string>;
  waitUntil: (p: Promise<unknown>) => void;
}

/** A listed registry that answered, with the index entries it may serve.
 *  `indexUrl` is where that index was read, and what a record resolves against. */
export interface CommunitySource {
  entry: CommunityEntry;
  indexUrl: string;
  modules: RegistryEntry[];
}

function checkApiVersion(apiVersion: number, url: string): void {
  if (apiVersion > REGISTRY_API_VERSION) {
    throw new Error(`${url} speaks registry apiVersion ${apiVersion}`);
  }
}

async function readSource(
  entry: CommunityEntry,
  reading: CommunityReading,
): Promise<CommunitySource> {
  const descriptor = descriptorUrl(entry);
  const { apiVersion } = await communityDocument(descriptor, RegistryDescriptor, reading.waitUntil);
  checkApiVersion(apiVersion, descriptor);
  const indexUrl = new URL('index.json', descriptor).href;
  const index = await communityDocument(indexUrl, RegistryIndex, reading.waitUntil);
  const rule = { ...entry, official: reading.official };
  const served = await Promise.all(index.map((row) => servedEntry(row, rule)));
  return { entry, indexUrl, modules: served.filter((row) => row !== null) };
}

/** Every listed registry that answers with documents that parse, in list order.
 *  One that does not is logged and skipped, so it never blanks the others. */
export async function readSources(
  list: CommunityList,
  reading: CommunityReading,
): Promise<CommunitySource[]> {
  const settled = await Promise.allSettled(
    list.registries.map((entry) => readSource(entry, reading)),
  );
  return settled.flatMap((result, i) => {
    if (result.status === 'fulfilled') {
      return [result.value];
    }
    report('community registry skipped', list.registries[i]?.id, result.reason);
    return [];
  });
}

async function readRecord(
  entry: CommunityEntry,
  id: string,
  reading: CommunityReading,
): Promise<ModuleRecord | null> {
  const source = await readSource(entry, reading);
  if (!source.modules.some((row) => row.id === id)) {
    return null;
  }
  const url = new URL(`m/${encodeURIComponent(id)}.json`, source.indexUrl).href;
  const record = await communityDocument(url, ModuleRecord, reading.waitUntil);
  checkApiVersion(record.apiVersion, url);
  return record.id === id ? servedRecord(record, { ...entry, official: reading.official }) : null;
}

/** The record of `id`, read from the one listed registry whose prefix covers it
 *  and filtered the way its index is, or `null` when no listed registry serves it. */
export async function readModule(
  list: CommunityList,
  id: string,
  reading: CommunityReading,
): Promise<ModuleRecord | null> {
  const entry = list.registries.find((candidate) => prefixCovers(candidate.prefix, id));
  if (!entry) {
    return null;
  }
  try {
    return await readRecord(entry, id, reading);
  } catch (err) {
    report('community module unavailable', id, err);
    return null;
  }
}
