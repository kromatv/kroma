import { z } from 'zod';
import { ModuleId } from './ids';

/** One field in an engine's add-form or a module's settings (mirrors the Rust
 * `ConfigField`, whose `type` is a free string: a kind this build does not know
 * renders as text). `min`, `max` and `help` come with a module's settings. */
export const EngineField = z.object({
  key: z.string(),
  label: z.string(),
  type: z.enum(['string', 'bool', 'number', 'select']).catch('string'),
  default: z.string().optional().catch(undefined),
  options: z.array(z.string()).optional(),
  placeholder: z.string().optional(),
  secret: z.boolean().optional(),
  required: z.boolean().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  help: z.string().optional(),
});
export type EngineField = z.infer<typeof EngineField>;

/** What one of a module's settings holds. */
export const ModuleConfigValue = z.union([z.string(), z.number(), z.boolean()]);
export type ModuleConfigValue = z.infer<typeof ModuleConfigValue>;

/** `GET /api/admin/modules/<id>/config`: the settings a module declares, worded in
 * the admin's language, what each one holds, and whether each secret is set. A
 * secret's value is never sent. */
export const ModuleConfigForm = z.object({
  fields: z.array(EngineField),
  values: z.record(z.string(), ModuleConfigValue),
  secrets: z.record(z.string(), z.boolean()),
});
export type ModuleConfigForm = z.infer<typeof ModuleConfigForm>;

/** One thing a module contributes: it answers `point`, under `id` when several
 * contributions to that point can be live at once. A contribution with an
 * add-flow also carries a display `label` plus either `fields` (a plain form) or
 * a custom `flow` discriminator the host page renders itself. */
export const EngineContribution = z.object({
  point: z.string(),
  id: z.string().optional(),
  label: z.string().optional(),
  fields: z.array(EngineField).optional(),
  flow: z.string().optional(),
});
export type EngineContribution = z.infer<typeof EngineContribution>;

/** What a module's frontend entry, and every chunk it imports statically, reads
 * from the host as it evaluates, as `{ [specifier]: names }`. */
export const EntryReads = z.record(z.string().max(256), z.array(z.string().max(256)).max(1024));
export type EntryReads = z.infer<typeof EntryReads>;

/** A module's frontend as its installed bundle carries it. `revision` moves with
 * every byte under the bundle's `fe/`, so a URL that carries it never goes
 * stale. `shared` is absent when the build declared nothing, and the host then
 * hands the entry every shared module. `native` is true when the bundle also
 * carries `native.js`, the one script a host that cannot import a URL
 * evaluates; a bundle without one, or a server that predates it, names none. */
export const ModuleFrontend = z.object({
  revision: z.string().regex(/^[0-9a-f]{8,64}$/),
  shared: EntryReads.optional(),
  native: z.boolean().optional().catch(undefined),
});
export type ModuleFrontend = z.infer<typeof ModuleFrontend>;

/** Where `kroma dev` serves a module's frontend entry while its author works
 * on it. The server names one only to the account that registered it. */
export const DevEntry = z.url({ protocol: /^https?$/ }).max(2048);

/** Where the admin put one module in one place: its rank among the modules
 * they ordered there, and whether they hid it there. */
export const ModulePlacing = z.object({
  rank: z.number().int().nonnegative().optional().catch(undefined),
  hidden: z.boolean().optional().catch(undefined),
});
export type ModulePlacing = z.infer<typeof ModulePlacing>;

/** How the admin arranged one place: the modules in `order` come first, in
 * that order, and a module in `hidden` adds nothing there. */
export const PlaceArrangement = z.object({
  order: z.array(z.string()).default([]),
  hidden: z.array(z.string()).default([]),
});
export type PlaceArrangement = z.infer<typeof PlaceArrangement>;

/** `GET /api/admin/modules/places`: every place the admin arranged, by place
 * key, a slot's name or `home-row`. A place absent here keeps every module, in
 * the default order. */
export const ModulePlaces = z.object({
  places: z.record(z.string(), PlaceArrangement),
});
export type ModulePlaces = z.infer<typeof ModulePlaces>;

/** One module from `GET /api/modules`: its manifest identity, admin `enabled`
 * flag (default true), the points it answers, and its frontend when the
 * installed bundle carries one. A server that predates `frontend` names only
 * `feRemote`, the manifest's claim that there is one. `devEntry` replaces the
 * installed frontend for the account running `kroma dev` on the module.
 * `places` says where the admin moved or hid it, by place key; a server that
 * predates it names none. */
export const ModuleInfo = z.object({
  id: ModuleId,
  name: z.string(),
  enabled: z.boolean().optional(),
  contributes: z.array(EngineContribution).optional(),
  feRemote: z.object({ module: z.string() }).optional().catch(undefined),
  frontend: ModuleFrontend.optional().catch(undefined),
  devEntry: DevEntry.optional().catch(undefined),
  places: z.record(z.string(), ModulePlacing).optional().catch(undefined),
});
export type ModuleInfo = z.infer<typeof ModuleInfo>;
