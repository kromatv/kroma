import { join } from 'node:path';
import type { ConfigPlugin } from 'expo/config-plugins';
import { IOSConfig, withDangerousMod } from 'expo/config-plugins';
import { OTHER_ICONS } from '../src/icons.ts';
import { type AppTarget, withAppTarget } from './app-target.ts';
import { artOf, place } from './art.ts';

const fileOf = (icon: string) => `${icon}.icon`;

const withIconFiles: ConfigPlugin = (config) =>
  withDangerousMod(config, [
    'ios',
    (cfg) => {
      const app = IOSConfig.Paths.getSourceRoot(cfg.modRequest.projectRoot);
      for (const icon of OTHER_ICONS) {
        place(artOf(icon, fileOf(icon)), join(app, fileOf(icon)));
      }
      return cfg;
    },
  ]);

function linkIcons({ project, name, set }: AppTarget): void {
  for (const icon of OTHER_ICONS) {
    const filepath = `${name}/${fileOf(icon)}`;
    if (!project.hasFile(filepath)) {
      IOSConfig.XcodeUtils.addResourceFileToGroup({
        filepath,
        groupName: name,
        project,
        isBuildFile: true,
      });
    }
  }
  set('ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES', `"${OTHER_ICONS.join(' ')}"`);
}

/** Gives the iPhone and iPad app the icons a person can change to. Xcode writes
 * them in its Info.plist. */
export const withIphoneIcons: ConfigPlugin = (config) =>
  withAppTarget(withIconFiles(config), linkIcons);
