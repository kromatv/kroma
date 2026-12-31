import type { ConfigPlugin } from 'expo/config-plugins';
import { IOSConfig, withXcodeProject } from 'expo/config-plugins';

const { getApplicationNativeTarget, getBuildConfigurationsForListId, getProjectName } =
  IOSConfig.XcodeUtils;

export interface BuildSetting {
  name: string;
  value: string;
}

/** Changes how Xcode builds the app itself, in every configuration. */
export const withBuildSetting: ConfigPlugin<BuildSetting> = (config, { name, value }) =>
  withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;
    const projectName = getProjectName(cfg.modRequest.projectRoot);
    const { target } = getApplicationNativeTarget({ project, projectName });
    const list = getBuildConfigurationsForListId(project, target.buildConfigurationList);
    for (const [, { buildSettings }] of list) {
      buildSettings[name] = value;
    }
    return cfg;
  });
