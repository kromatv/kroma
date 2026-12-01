import { PublicKey, REVERSE_DNS_ID, trimTrailingSlashes } from '@kromatv/registry';
import { z } from 'zod';

const DESCRIPTOR = '/registry.json';
const OFFICIAL_PREFIX = 'tv.kroma';

const RegistryUrl = z
  .url({ protocol: /^https$/ })
  .refine((url) => url.endsWith(DESCRIPTOR) || !/\.json\/?$/.test(url), {
    message: 'a registry root, or its registry.json',
  });

/** Whether `id` is `prefix` itself or a module id under it. */
export function prefixCovers(prefix: string, id: string): boolean {
  return id === prefix || id.startsWith(`${prefix}.`);
}

const Prefix = z
  .string()
  .regex(REVERSE_DNS_ID, 'a reverse-DNS prefix of at least two labels')
  .refine((prefix) => !prefixCovers(OFFICIAL_PREFIX, prefix), {
    message: `${OFFICIAL_PREFIX} is the official namespace`,
  });

/** One registry on the community list, as its author adds it by pull request:
 *  `prefix` is the id space it alone may serve, and `publicKey`, when set, the
 *  key every artifact it serves must be signed with. */
export const CommunityEntry = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: z.string().nonempty(),
  author: z.string().nonempty(),
  repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
  url: RegistryUrl,
  prefix: Prefix,
  publicKey: PublicKey.optional(),
});
export type CommunityEntry = z.infer<typeof CommunityEntry>;

const unique = (values: readonly string[]) => new Set(values).size === values.length;

const overlapping = (prefixes: readonly string[]) =>
  prefixes.some((outer, i) => prefixes.some((inner, j) => i !== j && prefixCovers(outer, inner)));

/** `apps/modules/community.json`: every id and every URL listed once, and no
 *  prefix equal to or inside another. */
export const CommunityList = z
  .strictObject({ registries: z.array(CommunityEntry) })
  .refine((list) => unique(list.registries.map((r) => r.id)), { message: 'an id is listed twice' })
  .refine((list) => unique(list.registries.map((r) => registryRoot(r.url))), {
    message: 'a registry is listed twice',
  })
  .refine((list) => !overlapping(list.registries.map((r) => r.prefix)), {
    message: 'two registries reserve overlapping prefixes',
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

/** The descriptor a listed registry is read from. */
export function descriptorUrl(entry: Pick<CommunityEntry, 'url'>): string {
  return `${registryRoot(entry.url)}${DESCRIPTOR}`;
}
