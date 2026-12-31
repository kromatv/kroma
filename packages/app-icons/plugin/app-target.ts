import type { ConfigPlugin, XcodeProject } from 'expo/config-plugins';
import { IOSConfig, withXcodeProject } from 'expo/config-plugins';

const { getApplicationNativeTarget, getBuildConfigurationsForListId } = IOSConfig.XcodeUtils;

export interface AppTarget {
  project: XcodeProject;
  name: string;
  /** Gives every configuration of the app the build setting `key`. */
  set: (key: string, value: string) => void;
}

function appTarget(project: XcodeProject, name: string): AppTarget {
  const { target } = getApplicationNativeTarget({ project, projectName: name });
  const configurations = getBuildConfigurationsForListId(project, target.buildConfigurationList);
  return {
    project,
    name,
    set: (key, value) => {
      for (const [, { buildSettings }] of configurations) {
        buildSettings[key] = value;
      }
    },
  };
}

/** Changes how Xcode builds the app itself. */
export const withAppTarget: ConfigPlugin<(app: AppTarget) => void> = (config, change) =>
  withXcodeProject(config, (cfg) => {
    const { projectName } = cfg.modRequest;
    if (!projectName) {
      throw new Error('app icons: Expo names no Xcode project to add them to.');
    }
    change(appTarget(cfg.modResults, projectName));
    return cfg;
  });
