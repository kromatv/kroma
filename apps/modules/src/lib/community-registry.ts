import { buildDescriptor, type RegistryEntry } from '@kromatv/registry';
import listed from '../../community.json';
import { type CommunityModule, type CommunityRegistry, CommunityList } from '#site/lib/community';
import {
  type CommunityReading,
  type CommunitySource,
  readModule,
  readSources,
} from '#site/lib/community-sources';
import { DOCUMENT_TTL, noSuchModule } from '#site/lib/registry';
import { type Env, jsonResponse, loadCatalog } from '#site/lib/source';

type WaitUntil = (p: Promise<unknown>) => void;

const REGISTRY_NAME = 'KROMA community';

/** Where the community registry lives on this site. */
export const COMMUNITY_PATH = '/community';

const communityList = () => CommunityList.parse(listed);

async function reading(env: Env, waitUntil: WaitUntil): Promise<CommunityReading> {
  const { parseCatalog } = await import('#site/catalog');
  const body = await loadCatalog(env, waitUntil);
  const catalog = body ? parseCatalog(body) : null;
  return { official: new Set(catalog?.modules.map((m) => m.id)), waitUntil };
}

async function servedModules(env: Env, waitUntil: WaitUntil): Promise<RegistryEntry[]> {
  const sources = await readSources(communityList(), await reading(env, waitUntil));
  return sources.flatMap((source) => source.modules);
}

/** `GET /community/registry.json`: the community registry, and the ids it serves. */
export async function communityDescriptorResponse(env: Env, waitUntil: WaitUntil, origin: string) {
  const modules = await servedModules(env, waitUntil);
  const descriptor = buildDescriptor(REGISTRY_NAME, `${origin}${COMMUNITY_PATH}`, modules);
  return jsonResponse(JSON.stringify(descriptor), DOCUMENT_TTL);
}

/** `GET /community/index.json`: every listed registry's index, merged. */
export async function communityIndexResponse(env: Env, waitUntil: WaitUntil) {
  return jsonResponse(JSON.stringify(await servedModules(env, waitUntil)), DOCUMENT_TTL);
}

/** `GET /community/m/{id}.json`: one module, as its author's registry serves it. */
export async function communityModuleResponse(id: string, env: Env, waitUntil: WaitUntil) {
  const record = await readModule(communityList(), id, await reading(env, waitUntil));
  return record ? jsonResponse(JSON.stringify(record), DOCUMENT_TTL) : noSuchModule();
}

function moduleOf(entry: RegistryEntry): CommunityModule {
  return {
    id: entry.id,
    name: entry.name,
    version: entry.version,
    summary: entry.tagline ?? entry.description ?? '',
    icon: entry.icon ?? null,
  };
}

function registryOf(source: CommunitySource): CommunityRegistry {
  return { ...source.entry, modules: source.modules.map(moduleOf) };
}

/** Each listed registry serving at least one module, as the page shows it. */
export async function communityRegistries(
  env: Env,
  waitUntil: WaitUntil,
): Promise<CommunityRegistry[]> {
  const sources = await readSources(communityList(), await reading(env, waitUntil));
  return sources.filter((source) => source.modules.length > 0).map(registryOf);
}
