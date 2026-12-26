// v3: every module is a WebAssembly component. `seam` goes, `helpers` and `component` come, and
// the rest is v2's.

import { z } from 'zod';
import { ConfigSettings } from './config.ts';
import { Helpers } from './helpers.ts';
import { ModuleCategory, WebAddress } from './listing.ts';
import { Ui } from './ui.ts';
import { ArtifactRef, Manifest as V2 } from './v2.ts';
import { ModuleNews, ModuleScreenshots, ModuleTranslations } from './words.ts';

const SCHEMA_VERSION = 3;

/** A module's `module.json`, as authored. */
export const Manifest = V2.omit({ seam: true }).extend({
  tagline: z
    .string()
    .nullish()
    .describe(
      'One sentence, in English, that says what this module does for a household. The guided setup offers the module by it.',
    ),
  translations: ModuleTranslations.nullish().describe(
    'The name, description, tagline, news and screenshots in each other language the module speaks, by language tag such as fr or pt-BR. A word left out, and a language not listed, read in English.',
  ),
  news: ModuleNews.nullish().describe(
    'What changed for the people who use this module, in English: one sentence a day, by date such as 2026-12-26. The Store shows the ten newest. A change nobody would notice has no place here.',
  ),
  screenshots: ModuleScreenshots.nullish().describe(
    "Pictures of this module's pages for the Store, in English, the best first: up to eight https addresses that answer with a PNG, a JPEG or a WebP and no redirect. They are shown 16 wide by 10 high, so 1600 by 1000 pixels fits. A picture that changes takes a new address.",
  ),
  repository: WebAddress.nullish().describe(
    "Where the module's source code lives, as an https address, down to its folder in a repository that holds several. The Store links to it. kroma publish fills in the GitHub repository it publishes to.",
  ),
  category: ModuleCategory.nullish().describe(
    'The shelf of the Store this module goes on. A module that names none goes on the last one, with the others that name none.',
  ),
  dataDirs: z
    .array(z.string().regex(/^[A-Za-z0-9_-]+$/))
    .nullish()
    .describe(
      "Directories under the server's data directory that hold this module's own state. The server opens them only to a module the official registry shipped; any other keeps its state in its own directory.",
    ),
  helpers: Helpers.nullish().describe(
    'Upstream programs the host fetches, verifies and starts for this module, by the name permissions.run declares them under. Each has one pinned build per platform, keyed <os>-<arch> as Rust names them, such as linux-x86_64.',
  ),
  config: ConfigSettings.nullish().describe(
    "Settings the admin adjusts on the module's page, drawn by the host from these fields. The server keeps each value under <module id>/<key>, and the module reads its own with the defaults applied.",
  ),
  component: z
    .strictObject({
      instances: z.number().int().min(1).max(16).nullish(),
      memoryMib: z.number().int().min(1).nullish(),
      cpuSeconds: z.number().int().min(1).nullish(),
    })
    .nullish()
    .describe(
      'What this module needs from the host beyond the default: instances answering at once (each has its own memory, so more than one fits only a module whose state lives in its database), the memory one may grow to, and the seconds of its own time one call may spend.',
    ),
  ui: Ui.nullish().describe(
    "The places in the app this module fills, by slot name, so the server and the Store know them without loading the module's page. A panel slot takes the component defineModule gives it under the same name; an action slot takes menu entries the core draws and runs by calling the module's own route. Needs a server floor of 0.1.40.",
  ),
});
export type Manifest = z.infer<typeof Manifest>;

/** Whether a module was built against the manifest contract this build speaks.
 *  A bundle that was not is refused rather than read on a best-effort basis: a v2
 *  bundle carries a native binary this contract has no way to run. */
export function speaksCurrentSchema(manifest: Pick<Manifest, 'schemaVersion'>): boolean {
  return manifest.schemaVersion === SCHEMA_VERSION;
}

/** The least a registry document can be built from: a manifest, an icon, and
 *  the one build it ships. */
export const DescribedModule = Manifest.extend({
  category: z.string().nullish(),
  icon: z.string().nullish(),
  artifacts: z.array(ArtifactRef),
});
export type DescribedModule = z.infer<typeof DescribedModule>;
