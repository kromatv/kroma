import type { ConfigPlugin } from 'expo/config-plugins';
import { createRunOncePlugin } from 'expo/config-plugins';
import { withAndroidIcons } from './android.ts';
import { withAppleTvIcons } from './apple-tv.ts';
import { withIphoneIcons } from './iphone.ts';

export interface AppIconsOptions {
  formFactor: 'mobile' | 'tv';
}

/** Puts every icon of the app in its native projects, the ones a person changes
 * to included. List it first in `plugins`: Expo runs the plugins from the last
 * to the first, and this one renames the activity the others look for. */
export const withAppIcons: ConfigPlugin<AppIconsOptions> = (config, { formFactor }) =>
  withAndroidIcons(formFactor === 'tv' ? withAppleTvIcons(config) : withIphoneIcons(config), {
    formFactor,
  });

export default createRunOncePlugin(withAppIcons, 'kroma-app-icons', '1.0.0');
