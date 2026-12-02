// Manifest schema v3: every module is a WebAssembly component. What only a native
// module needed is gone (`seam`), and what a component asks of its host is new
// (`helpers`, `component`). Everything else is v2's, imported rather than copied,
// so the two cannot drift where they agree.

import { z } from 'zod';
import { ConfigSettings } from './config.ts';
import { Helpers } from './helpers.ts';
import { Ui } from './ui.ts';
import { ArtifactRef, Manifest as V2 } from './v2.ts';
import { ModuleTranslations } from './words.ts';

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
    'The name, description and tagline in each other language the module speaks, by language tag such as fr or pt-BR. A word left out, and a language not listed, read in English.',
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
  icon: z.string().nullish(),
  artifacts: z.array(ArtifactRef),
});
export type DescribedModule = z.infer<typeof DescribedModule>;
