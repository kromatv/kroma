import { ModuleAbout } from '@kromatv/client/modules';

type Declared = object | undefined;

/** Who made a module, its licence and where its source is: as the manifest the
 *  server holds says, else as the catalog's row does, each on its own. */
export function aboutOf(installed: Declared, entry: Declared): ModuleAbout {
  const held = ModuleAbout.parse(installed ?? {});
  const listed = ModuleAbout.parse(entry ?? {});
  return {
    author: held.author ?? listed.author,
    license: held.license ?? listed.license,
    repository: held.repository ?? listed.repository,
    homepage: held.homepage ?? listed.homepage,
    category: held.category ?? listed.category,
  };
}
