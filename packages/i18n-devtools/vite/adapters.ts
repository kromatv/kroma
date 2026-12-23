import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

/**
 * Where the tools go in for each engine, and what they inspect it through.
 *
 * The anchor is a module the app always loads when it translates through that
 * engine - its own front door - so the tools arrive with the first message and
 * a shell configures nothing.
 *
 * `wire` is for an engine whose messages are standalone functions: it swaps the
 * namespace the app calls through for one the adapter owns, which puts every
 * `m.hello()` through the inspector. A named import still resolves past it.
 */
export const ADAPTERS = {
  kroma: {
    anchor: /[\\/]i18n[\\/]src[\\/]react[\\/]provider\.tsx$/,
    engine: '@kromatv/i18n-devtools/kroma',
    wire: (code: string) => code,
    catalogs: true,
  },
  paraglide: {
    anchor: /[\\/]paraglide[\\/]messages\.js$/,
    engine: '@kromatv/i18n-devtools/paraglide',
    wire: throughParaglide,
    catalogs: false,
  },
} as const;

const NAMESPACE = /export \* as m from '([^']+)';?/;

function throughParaglide(code: string, engine: string): string {
  const found = NAMESPACE.exec(code);
  if (!found) {
    return code;
  }
  return code.replace(
    found[0],
    [
      `import * as __kromaI18nRuntime from './runtime.js';`,
      `import * as __kromaI18nMessages from '${found[1]}';`,
      `import { paraglide as __kromaI18nParaglide } from '${engine}';`,
      'export const m = __kromaI18nParaglide({',
      '  runtime: __kromaI18nRuntime,',
      '  messages: __kromaI18nMessages,',
      '}).messages;',
    ].join('\n'),
  );
}

/** Which engine an app translates through: the one it depends on. */
export type Adapter = keyof typeof ADAPTERS;

const SPEAKS: Record<string, Adapter> = {
  '@inlang/paraglide-js': 'paraglide',
  '@kromatv/i18n': 'kroma',
};

const Dependencies = z.record(z.string(), z.unknown()).nullish();
const Manifest = z.object({ dependencies: Dependencies, devDependencies: Dependencies });

/** The engine the app at `from` translates through, this repository's own where nothing says. */
export function speaks(from: string): Adapter {
  try {
    const { dependencies, devDependencies } = Manifest.parse(
      JSON.parse(readFileSync(join(from, 'package.json'), 'utf8')),
    );
    const named = { ...dependencies, ...devDependencies };
    return Object.entries(SPEAKS).find(([dependency]) => named[dependency])?.[1] ?? 'kroma';
  } catch {
    return 'kroma';
  }
}
