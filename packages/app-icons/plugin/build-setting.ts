import type { ConfigPlugin } from 'expo/config-plugins';
import { IOSConfig, withXcodeProject } from 'expo/config-plugins';

const { getApplicationNativeTarget, getBuildConfigurationsForListId } = IOSConfig.XcodeUtils;

export interface BuildSetting {
  name: string;
  value: string;
}

/** Changes how Xcode builds the app itself, in every configuration. */
export const withBuildSetting: ConfigPlugin<BuildSetting> = (config, { name, value }) =>
  withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;
    const { projectName } = cfg.modRequest;
    if (!projectName) {
      throw new Error('app icons: Expo names no Xcode project to add them to.');
    }
    const { target } = getApplicationNativeTarget({ project, projectName });
    const list = getBuildConfigurationsForListId(project, target.buildConfigurationList);
    for (const [, { buildSettings }] of list) {
      buildSettings[name] = value;
    }
    return cfg;
  });
