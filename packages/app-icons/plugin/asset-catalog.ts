import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ConfigPlugin } from 'expo/config-plugins';
import { IOSConfig, withDangerousMod } from 'expo/config-plugins';
import { OTHER_ICONS } from '../src/icons.ts';

const INFO = { author: 'xcode', version: 1 };

/** Makes `folder` a part of an asset catalog, with what Xcode reads there. */
export function writeContents(folder: string, contents: object): void {
  mkdirSync(folder, { recursive: true });
  writeFileSync(
    join(folder, 'Contents.json'),
    JSON.stringify({ ...contents, info: INFO }, null, 2),
  );
}

/** Has `write` put each icon a person can change to in the app's asset catalog. */
export const withIconsInCatalog: ConfigPlugin<(icon: string, catalog: string) => void> = (
  config,
  write,
) =>
  withDangerousMod(config, [
    'ios',
    (cfg) => {
      const app = IOSConfig.Paths.getSourceRoot(cfg.modRequest.projectRoot);
      for (const icon of OTHER_ICONS) {
        write(icon, join(app, 'Images.xcassets'));
      }
      return cfg;
    },
  ]);
