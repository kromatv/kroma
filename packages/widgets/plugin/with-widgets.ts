import type { ConfigPlugin } from 'expo/config-plugins';
import { createRunOncePlugin } from 'expo/config-plugins';
import { withAndroidWidgets } from './android.ts';
import type { WidgetPlatform, WidgetsPluginOptions } from './compile.ts';
import { withIosWidgets } from './ios.ts';

const PLATFORMS: Record<WidgetPlatform, ConfigPlugin<WidgetsPluginOptions>> = {
  ios: withIosWidgets,
  android: withAndroidWidgets,
};

const EVERY_PLATFORM: WidgetPlatform[] = ['ios', 'android'];

/** Compiles the app's widgets and adds what each platform draws them with:
 * the WidgetKit extension on iOS, the Glance receivers on Android. */
export const withWidgets: ConfigPlugin<WidgetsPluginOptions> = (config, options) =>
  (options.platforms ?? EVERY_PLATFORM).reduce(
    (next, platform) => PLATFORMS[platform](next, options),
    config,
  );

export default createRunOncePlugin(withWidgets, 'kroma-widgets', '1.0.0');
