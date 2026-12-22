import { type ConfigPlugin, createRunOncePlugin, withPodfileProperties } from 'expo/config-plugins';
import { z } from 'zod';

const TvPlugin = z.tuple([
  z.literal('@kromatv/react-native-tv'),
  z.object({ tvos: z.object({ tvosDeploymentTarget: z.string() }) }),
]);

/**
 * Gives the Podfile the oldest tvOS that `@kromatv/react-native-tv` gives the
 * Xcode project, `tvos.tvosDeploymentTarget` in app.json. Without it the call
 * engine's pod, which wants tvOS 17, does not install.
 */
export const withTvosFloor: ConfigPlugin = (config) => {
  const read = config.plugins?.map((plugin) => TvPlugin.safeParse(plugin)).find((it) => it.success);
  if (!read?.success) {
    throw new Error('with-tvos-floor: app.json names no tvosDeploymentTarget.');
  }
  const [, { tvos }] = read.data;
  return withPodfileProperties(config, (cfg) => {
    cfg.modResults['ios.deploymentTarget'] = tvos.tvosDeploymentTarget;
    return cfg;
  });
};

export default createRunOncePlugin(withTvosFloor, 'kroma-tvos-floor', '1.0.0');
