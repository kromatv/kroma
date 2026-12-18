import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { TemplateBundle } from '../src/template/schema.ts';

/** A platform the plugin can add widgets to. */
export type WidgetPlatform = 'ios' | 'android';

/** What an app gives the plugin. `entry` is a module exporting `widgets`, an
 * array of `defineWidget` results; `mark` is a square PNG drawn wherever a
 * template places a `mark`. Both are paths from the project root. `platforms`
 * defaults to both. */
export type WidgetsPluginOptions = { entry: string; mark?: string; platforms?: WidgetPlatform[] };

/** Compiles the app's widgets to `out` with bun, the runtime that reads the
 * widget TSX as written, and returns the bundle the native targets are built
 * from. Expo runs config plugins under Node, which cannot. */
export function compileTemplates(
  projectRoot: string,
  options: WidgetsPluginOptions,
  out: string,
): TemplateBundle {
  const manifest = createRequire(join(projectRoot, 'package.json')).resolve(
    '@kromatv/widgets/package.json',
  );
  const runner = join(dirname(manifest), 'plugin', 'compile-runner.ts');
  execFileSync('bun', [runner, join(projectRoot, options.entry), out], { stdio: 'inherit' });
  return TemplateBundle.parse(JSON.parse(readFileSync(out, 'utf8')));
}
