import {
  Contribution,
  Helpers,
  ModuleCategory,
  ModuleNews,
  ModuleTranslations,
  Permissions,
  PointReq,
  SettingsScope,
  Storage,
  Ui,
  WebAddress,
} from '@kromatv/registry';
import { z } from 'zod';
import { ModuleId } from './ids';

const DependencyMap = z.record(z.string(), z.string());

/** What a module declares it may do and reach, as its catalog row or its bundle
 *  says. Each part is null when the source does not say, or says something this
 *  client cannot read. */
export const DeclaredAccess = z.object({
  permissions: Permissions.nullish().catch(null),
  storage: Storage.nullish().catch(null),
  settings: SettingsScope.nullish().catch(null),
  helpers: Helpers.nullish().catch(null),
});
export type DeclaredAccess = z.infer<typeof DeclaredAccess>;

/** Where a module says it shows up, as its catalog row or its bundle says: the
 *  places in the app it fills, by slot name, and the points it answers. Each is
 *  null when the source does not say, or says something this client cannot
 *  read. */
export const DeclaredPlaces = z.object({
  ui: Ui.nullish().catch(null),
  contributes: z.array(Contribution).nullish().catch(null),
});
export type DeclaredPlaces = z.infer<typeof DeclaredPlaces>;

/** Who made a module, its licence and where its source is, as its catalog row
 *  or its manifest says. An address that is not https reads as not said, and so
 *  does a shelf this client does not know. */
export const ModuleAbout = z.object({
  author: z.string().nullish().catch(null),
  license: z.string().nullish().catch(null),
  repository: WebAddress.nullish().catch(null),
  homepage: WebAddress.nullish().catch(null),
  category: ModuleCategory.nullish().catch(null),
});
export type ModuleAbout = z.infer<typeof ModuleAbout>;

/** Why this server cannot take a catalog entry, for the client to word. */
export const StoreRefusal = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('schema'), built: z.number(), speaks: z.number() }),
  z.object({ kind: z.literal('unknownEngine'), engine: z.string() }),
  z.object({
    kind: z.literal('engine'),
    engine: z.string(),
    range: z.string(),
    serverVersion: z.string(),
  }),
  z.object({ kind: z.literal('interface'), built: z.string(), implements: z.string() }),
  z.object({ kind: z.literal('coreSchema'), needs: z.string(), has: z.number() }),
  z.object({
    kind: z.literal('coreTable'),
    table: z.string(),
    built: z.number(),
    changed: z.number(),
  }),
  z.object({ kind: z.literal('native') }),
  z.object({
    kind: z.literal('signature'),
    problem: z.enum(['unsigned', 'unreadable', 'mismatched', 'otherKey', 'otherThanInstalled']),
  }),
  z.object({ kind: z.literal('needed'), by: z.array(z.string()) }),
]);
export type StoreRefusal = z.infer<typeof StoreRefusal>;

/** One catalog entry, enriched server-side (`GET /api/admin/store/catalog`):
 * the picked artifact, installed/update state, and the compatibility verdict
 * with its reason. */
export const StoreModule = DeclaredAccess.extend(ModuleAbout.shape).extend({
  id: ModuleId,
  name: z.string(),
  version: z.string(),
  description: z.string(),
  tagline: z.string().nullish(),
  translations: ModuleTranslations.nullish().catch(null),
  news: ModuleNews.nullish().catch(null),
  /** The pictures of its pages, by the language they are in, as paths on the server. */
  screenshots: z.record(z.string(), z.array(z.string())).nullish().catch(null),
  library: z.boolean(),
  icon: z.string().nullish(),
  engines: z.record(z.string(), z.string()).default({}),
  dependencies: DependencyMap,
  optionalDependencies: DependencyMap,
  contributes: z.array(Contribution),
  ui: DeclaredPlaces.shape.ui,
  consumes: z.array(PointReq),
  url: z.string().nullish(),
  size: z.number().nullish(),
  sha256: z.string().nullish(),
  /** The `ed25519-` key that signed it, null when nobody did or the signature does not hold. */
  signer: z.string().nullish(),
  installedVersion: z.string().nullish(),
  updateAvailable: z.boolean(),
  updateBlocked: z.boolean().default(false),
  compatible: z.boolean(),
  reason: z.string().nullish(),
  refusal: StoreRefusal.nullish().catch(null),
  source: z.string(),
  /** It asks for more than the installed version, so no automatic update takes it. */
  widensPermissions: z.boolean().default(false),
  official: z.boolean().default(false),
  /** The registry's newest version, when this server refuses it and this entry is an older one. */
  newest: z
    .object({
      version: z.string(),
      refusal: StoreRefusal.nullish().catch(null),
      reason: z.string().nullish(),
    })
    .nullish()
    .catch(null),
});
export type StoreModule = z.infer<typeof StoreModule>;

/** What a module may do, as its manifest declares it. */
export type ModulePermissions = NonNullable<StoreModule['permissions']>;

/** One registry row: the stored entry merged with its fetch outcome (`skipped`
 * carries why a row was not consulted; `shadowed` the ids a higher-priority
 * registry already claimed). `community` marks the pinned community catalog,
 * which the `moduleCommunityRegistry` setting turns on. */
export const StoreRegistry = z.object({
  name: z.string(),
  url: z.string(),
  official: z.boolean(),
  community: z.boolean().default(false),
  enabled: z.boolean(),
  /** It is a Git repository, which offers signed modules only. */
  repository: z.boolean().default(false),
  /** The one key its modules must be signed by, kept when it was added. */
  signer: z.string().nullish(),
  skipped: z.string().nullish(),
  error: z.string().nullish(),
  moduleCount: z.number(),
  shadowed: z.array(z.string()),
});
export type StoreRegistry = z.infer<typeof StoreRegistry>;

/** `GET /api/admin/store/catalog`, merged across every configured registry.
 * `registryUrl` and the top-level `error` describe the OFFICIAL registry only
 * (legacy shape); `registries` carries every row. */
export const StoreCatalog = z.object({
  schema: z.number(),
  serverVersion: z.string(),
  registryUrl: z.string(),
  error: z.string().nullish(),
  registries: z.array(StoreRegistry),
  modules: z.array(StoreModule),
  setup: z.array(ModuleId).default([]),
  /** The `ed25519-` keys KROMA signs its own modules with. */
  kromaKeys: z.array(z.string()).default([]),
});
export type StoreCatalog = z.infer<typeof StoreCatalog>;

/** One resolved row of an install plan, dependencies first. `requested` is
 * false for a module that rides along as a dependency. */
export const StorePlanModule = DeclaredAccess.extend(DeclaredPlaces.shape).extend({
  id: ModuleId,
  name: z.string(),
  version: z.string(),
  size: z.number().nullish(),
  installedVersion: z.string().nullish(),
  requested: z.boolean(),
  /** An earlier version than the installed one. */
  goesBack: z.boolean().default(false),
  widensPermissions: z.boolean().default(false),
  /** The installed copy was uploaded, or came from another catalog. */
  installedElsewhere: z.boolean().default(false),
  official: z.boolean().default(false),
});
export type StorePlanModule = z.infer<typeof StorePlanModule>;

/** A compatible, not-yet-installed opt-in the install dialog offers: a
 * declared optional dependency (`point` null), or a contributor to a point the
 * plan `consumes` and nothing answers (`point` = the one it would answer).
 * `for` names the module asking. */
export const StoreOptionalModule = z.object({
  id: ModuleId,
  name: z.string(),
  version: z.string(),
  size: z.number().nullish(),
  description: z.string().nullish(),
  point: z.string().nullish(),
  for: z.string().nullish(),
  /** The only way to answer a consumed point; the dialog checks it. */
  suggested: z.boolean(),
});
export type StoreOptionalModule = z.infer<typeof StoreOptionalModule>;

/** A point no installed, planned or available module answers. */
export const StoreMissingPoint = z.object({
  point: z.string(),
  id: z.string().nullish(),
  for: z.string(),
});
export type StoreMissingPoint = z.infer<typeof StoreMissingPoint>;

/** `POST /api/admin/store/plan`: the dry-run behind the install dialog. */
export const StorePlan = z.object({
  requested: z.string(),
  /** The requested version is an earlier one, which no update will replace. */
  held: z.boolean().default(false),
  modules: z.array(StorePlanModule),
  optional: z.array(StoreOptionalModule),
  missing: z.array(StoreMissingPoint),
  totalSize: z.number(),
});
export type StorePlan = z.infer<typeof StorePlan>;

/** `POST /api/admin/store/install-id`: everything actually installed, deps
 * included, in install order. `op` names the `module.op.*` stream that carried
 * this operation's progress. `signer` is the `ed25519-` key each module is now
 * pinned to, null when its version was unsigned. */
export const StoreInstallReport = z.object({
  op: z.string(),
  requested: z.string(),
  installed: z.array(
    z.object({
      id: z.string(),
      name: z.string().nullish(),
      version: z.string().nullish(),
      signer: z.string().nullish(),
    }),
  ),
});
export type StoreInstallReport = z.infer<typeof StoreInstallReport>;

/** One published version of a module, and what this server makes of it. */
export const StoreVersion = z.object({
  version: z.string(),
  /** ISO 8601. Null when its registry does not date its versions. */
  releasedAt: z.string().nullish(),
  size: z.number().nullish(),
  compatible: z.boolean(),
  reason: z.string().nullish(),
  refusal: StoreRefusal.nullish().catch(null),
});
export type StoreVersion = z.infer<typeof StoreVersion>;

/** `GET /api/admin/store/{id}/versions`, newest first. */
export const StoreVersions = z.object({
  id: ModuleId,
  versions: z.array(StoreVersion),
});
export type StoreVersions = z.infer<typeof StoreVersions>;

/** The structured `409 Conflict` body of `POST /api/admin/store/install-id`:
 * a later version upgraded the module's data past what the asked one reads.
 * `copiedAt`, in Unix seconds, dates the copy it would go back to, and is null
 * when none was kept. Sent again with `rewindsData`, the install goes ahead. */
export const StoreDataConflict = z.object({
  error: z.string(),
  kind: z.literal('data'),
  copiedAt: z.number().nullish(),
});
export type StoreDataConflict = z.infer<typeof StoreDataConflict>;

/** `POST /api/admin/store/update`: the batch update outcome. */
export const StoreUpdateResult = z.object({
  updated: z.array(z.object({ id: z.string(), from: z.string(), to: z.string() })),
  failed: z.array(z.object({ id: z.string(), error: z.string() })),
  /** Held back because the update asks for more than the installed version. */
  needsConsent: z.array(z.string()).default([]),
});
export type StoreUpdateResult = z.infer<typeof StoreUpdateResult>;

/** `POST /api/admin/store/inspect`: what a `.kmod` declares, read before it is
 * installed so an operator can accept it. */
export const StoreBundleInspection = DeclaredAccess.extend(DeclaredPlaces.shape)
  .extend(ModuleAbout.shape)
  .extend({
    id: z.string(),
    name: z.string(),
    version: z.string(),
    description: z.string().nullish(),
    tagline: z.string().nullish(),
    translations: ModuleTranslations.nullish(),
    news: ModuleNews.nullish().catch(null),
    /** The picture the bundle carries, as a `data:` URL. */
    icon: z.string().nullish(),
    installedVersion: z.string().nullish(),
    widensPermissions: z.boolean().default(false),
  });
export type StoreBundleInspection = z.infer<typeof StoreBundleInspection>;

/** `POST /api/admin/store/registry-preview`: what a candidate registry URL
 * serves, fetched before the row is saved. */
export const StoreRegistryPreview = z.object({
  ok: z.boolean(),
  error: z.string().nullish(),
  /** The address that answered, when it is not the one asked. */
  url: z.string().nullish(),
  repository: z.boolean().default(false),
  /** The key every module is signed by, null when they share none. */
  signer: z.string().nullish(),
  unsigned: z.number().default(0),
  moduleCount: z.number(),
  modules: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      translations: ModuleTranslations.nullish(),
      version: z.string(),
      library: z.boolean(),
      icon: z.string().nullish(),
    }),
  ),
});
export type StoreRegistryPreview = z.infer<typeof StoreRegistryPreview>;

/** `POST /api/admin/modules/{id}/enabled`. `warning` reports a module that
 * failed to start; the flag is set either way, the admin asked for it. */
export const ModuleEnabledResult = z.object({
  id: ModuleId,
  enabled: z.boolean(),
  warning: z.string().nullish(),
});
export type ModuleEnabledResult = z.infer<typeof ModuleEnabledResult>;

/** `POST /api/admin/modules/{id}/held`. While `held`, no update replaces the
 * installed version. */
export const ModuleHeldResult = z.object({ id: ModuleId, held: z.boolean() });
export type ModuleHeldResult = z.infer<typeof ModuleHeldResult>;

/** `POST /api/admin/modules/{id}/restart`. `running` is what the supervisor
 * reports once the process is back up. */
export const ModuleRestartResult = z.object({
  restarted: z.boolean(),
  running: z.boolean(),
});
export type ModuleRestartResult = z.infer<typeof ModuleRestartResult>;

/** The structured `409 Conflict` body of `DELETE /api/admin/store/{id}`: who
 * still depends on the module, so the UI can offer an informed force. */
export const StoreUninstallConflict = z.object({
  error: z.string(),
  dependents: z.array(z.string()),
});
export type StoreUninstallConflict = z.infer<typeof StoreUninstallConflict>;
