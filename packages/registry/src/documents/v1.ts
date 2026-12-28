// Anyone hosts a registry, so every document read is untrusted: these schemas are the trust
// boundary.

import { z } from 'zod';
import { Permissions } from '../manifest/permissions.ts';
import { Helpers } from '../manifest/helpers.ts';
import { SettingsScope } from '../manifest/settings-scope.ts';
import { Storage } from '../manifest/storage.ts';
import { Ui } from '../manifest/ui.ts';
import { ModuleNews, ModuleScreenshots, ModuleTranslations } from '../manifest/words.ts';
import { ArtifactSignature } from '../signature.ts';

/** Subresource-Integrity form of a sha256 digest: `sha256-<base64>`. */
export const Integrity = z.string().regex(/^sha256-[A-Za-z0-9+/]{43}=$/, 'not an sha256 SRI');

// Loose, not stripped: a provider entry carries what the "add engine" picker draws (`label`,
// `flow`, `fields`).
export const PointDef = z
  .object({
    name: z.string(),
    version: z.number().int().positive().nullish(),
    methods: z.array(z.string()).nullish(),
  })
  .catchall(z.json());
// Loose, not stripped: `label`, `flow` and `fields` drive the "add engine" picker.
export const Contribution = z
  .object({
    point: z.string(),
    version: z.number().int().positive().nullish(),
    id: z.string().nullish(),
  })
  .catchall(z.json());
export const PointReq = z
  .object({
    point: z.string(),
    version: z.string().nullish(),
    id: z.string().nullish(),
    optional: z.boolean().nullish(),
  })
  .catchall(z.json());

export const RegistryArtifact = z.object({
  // `null` for a bundle with no native binary.
  target: z.string().nullish(),
  url: z.string(),
  size: z.number().int().nonnegative(),
  integrity: Integrity,
  // sha256 of the uncompressed tar: tells the publisher whether the bundle changed. No installer
  // checks it.
  contentHash: Integrity.nullish(),
  signature: ArtifactSignature.nullish(),
});
export type RegistryArtifact = z.infer<typeof RegistryArtifact>;

const DependencyMap = z.record(z.string(), z.string());

/** Everything that is true of one *version* of a module. */
export const RegistryVersion = z.object({
  // The manifest schema the bundle was built against, not the document's own `apiVersion`.
  schemaVersion: z.number().int().nullish(),
  engines: z.record(z.string(), z.string()).nullish(),
  library: z.boolean().nullish(),
  dependencies: DependencyMap.nullish(),
  optionalDependencies: DependencyMap.nullish(),
  definesPoints: z.array(PointDef).nullish(),
  contributes: z.array(Contribution).nullish(),
  consumes: z.array(PointReq).nullish(),
  permissions: Permissions.nullish(),
  storage: Storage.nullish(),
  settings: SettingsScope.nullish(),
  helpers: Helpers.nullish(),
  ui: Ui.nullish()
    .catch(undefined)
    .describe(
      'The places in the app this version fills, by slot name, as its manifest declares them, so an install screen can name them before anything is downloaded. A value this build cannot read is left out.',
    ),
  artifacts: z.array(RegistryArtifact),
  releasedAt: z
    .string()
    .nullish()
    .describe(
      'When this version came out, as an ISO 8601 date and time, so a list of versions can date it.',
    ),
});
export type RegistryVersion = z.infer<typeof RegistryVersion>;

const ModuleMeta = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullish(),
  tagline: z.string().nullish(),
  translations: ModuleTranslations.nullish(),
  news: ModuleNews.nullish(),
  screenshots: ModuleScreenshots.nullish(),
  author: z.string().nullish(),
  homepage: z.string().nullish(),
  repository: z.string().nullish(),
  license: z.string().nullish(),
  category: z.string().nullish(),
  keywords: z.array(z.string()).nullish(),
  tags: z.array(z.string()).nullish(),
  icon: z.string().nullish(),
});

/** `GET /index.json`: one entry per module, carrying the version a bare install
 *  resolves to. Enough to render a store and judge compatibility in ONE request. */
export const RegistryEntry = ModuleMeta.extend(RegistryVersion.shape).extend({
  version: z.string(),
});
export type RegistryEntry = z.infer<typeof RegistryEntry>;

export const RegistryIndex = z.array(RegistryEntry);

/** `GET /m/{id}.json`: every version the registry serves, plus the named
 *  channels that point into them. */
export const ModuleRecord = ModuleMeta.extend({
  apiVersion: z.number().int().min(1),
  latest: z.string(),
  distTags: z.record(z.string(), z.string()).default({}),
  versions: z.record(z.string(), RegistryVersion),
});
export type ModuleRecord = z.infer<typeof ModuleRecord>;

/** `GET /registry.json`: who this registry is and which ids it serves. */
export const RegistryDescriptor = z.object({
  apiVersion: z.number().int().min(1),
  name: z.string(),
  url: z.string(),
  modules: z.array(z.string()),
  setup: z
    .array(z.string())
    .nullish()
    .describe(
      "The modules a server's guided setup offers, in the order it offers them. A server reads it from its official registry alone.",
    ),
});
export type RegistryDescriptor = z.infer<typeof RegistryDescriptor>;
