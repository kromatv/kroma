import { z } from 'zod';
import type { RequestContext } from '../../core/client';
import type { ModuleId } from './ids';
import { type ModuleMount, moduleApi } from './module-api';
import { ModuleConfigForm, type ModuleConfigValue, ModuleInfo, ModulePlaces } from './schemas';

const Relayed = z.array(z.unknown()).transform((entries) =>
  entries.flatMap((entry) => {
    const parsed = ModuleInfo.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  }),
);

const configPath = (id: ModuleId) => `/admin/modules/${encodeURIComponent(id)}/config`;
const PLACES_PATH = '/admin/modules/places';

/** The module registry, and the door to one module's own admin API. */
export default function modulesApi(ctx: RequestContext) {
  return {
    /** Modules on this server with their enabled flag + capabilities; drives the
     * admin console's data-driven ADD flows. */
    list: () => ctx.get('/modules', Relayed),

    /** The settings module `id` declares, as its admin form draws them. */
    config: (id: ModuleId) => ctx.get(configPath(id), ModuleConfigForm),

    /** Save the settings `patch` names; a refused patch saves none of them. An
     * empty secret keeps the one already saved. Answers the form as it now stands. */
    saveConfig: (id: ModuleId, patch: Readonly<Record<string, ModuleConfigValue>>) =>
      ctx.put(configPath(id), ModuleConfigForm, { body: patch }),

    /** How the admin arranged what modules add to each place in the app. */
    places: () => ctx.get(PLACES_PATH, ModulePlaces),

    /** Replace every place's arrangement. Answers what the server now holds. */
    arrangePlaces: (places: ModulePlaces['places']) =>
      ctx.put(PLACES_PATH, ModulePlaces, { body: { places } }),

    /** The API of one module, addressed by its id, at its admin mount
     * `/api/admin/m/<id>` unless `mount` says `account`. A module's routes are
     * its own, so they are not part of this facade and cannot collide with a
     * core route. */
    api: (id: ModuleId, mount: ModuleMount = 'admin') => moduleApi(ctx, id, mount),
  };
}

declare module '../../core/client' {
  interface Domains {
    modules: ReturnType<typeof modulesApi>;
  }
}
