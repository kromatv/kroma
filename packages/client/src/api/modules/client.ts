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
    list: () => ctx.get('/modules', Relayed),

    config: (id: ModuleId) => ctx.get(configPath(id), ModuleConfigForm),

    /** A refused patch saves nothing. An empty secret keeps the saved one. */
    saveConfig: (id: ModuleId, patch: Readonly<Record<string, ModuleConfigValue>>) =>
      ctx.put(configPath(id), ModuleConfigForm, { body: patch }),

    places: () => ctx.get(PLACES_PATH, ModulePlaces),

    /** Replaces every place's arrangement. */
    arrangePlaces: (places: ModulePlaces['places']) =>
      ctx.put(PLACES_PATH, ModulePlaces, { body: { places } }),

    /** Under `/api/admin/m/<id>` unless `mount` says `account`. A module's routes are its own, so
     * they are not part of this client. */
    api: (id: ModuleId, mount: ModuleMount = 'admin') => moduleApi(ctx, id, mount),
  };
}

declare module '../../core/client' {
  interface Domains {
    modules: ReturnType<typeof modulesApi>;
  }
}
