import { site } from '@kromatv/site-meta';
import type { SiteModule } from '#site/lib/modules';
import { m } from '#site/paraglide/messages';

const TEACHES: readonly (readonly [id: string, teaches: () => string])[] = [
  ['tv.kroma.lights', m.dev_own_lights],
  ['tv.kroma.trailers', m.dev_own_trailers],
  ['tv.kroma.whisper', m.dev_own_whisper],
  ['tv.kroma.remote', m.dev_own_remote],
  ['tv.kroma.import.plex', m.dev_own_import],
  ['tv.kroma.torrents', m.dev_own_torrents],
];

export interface OwnModule {
  mod: SiteModule;
  teaches: string;
  source: string;
}

/** The modules KROMA ships that are worth reading, with what each one shows. */
export function ownModules(modules: readonly SiteModule[]): OwnModule[] {
  return TEACHES.flatMap(([id, teaches]) => {
    const mod = modules.find((one) => one.id === id);
    const source = `${site.modulesRepo}/tree/main/modules/${id}`;
    return mod ? [{ mod, teaches: teaches(), source }] : [];
  });
}
