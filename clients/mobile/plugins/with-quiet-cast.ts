import type { ConfigPlugin } from 'expo/config-plugins';
import { createRunOncePlugin, withAppDelegate } from 'expo/config-plugins';

const QUIET = 'options.disableAnalyticsLogging = true';

const ANCHOR = /^( *)GCKCastContext\.setSharedInstanceWith\(options\)/m;

/** The AppDelegate `src` with the diagnostics of the Google Cast SDK turned
 *  off before the SDK starts, see docs/reference/google-cast-data.md. */
export function quietCast(src: string): string {
  if (src.includes(QUIET)) {
    return src;
  }
  if (!ANCHOR.test(src)) {
    throw new Error(
      'with-quiet-cast: Google Cast does not start in the AppDelegate - list this plugin before react-native-google-cast.',
    );
  }
  return src.replace(ANCHOR, `$1${QUIET}\n$&`);
}

const withQuietCast: ConfigPlugin = (config) =>
  withAppDelegate(config, (cfg) => {
    cfg.modResults.contents = quietCast(cfg.modResults.contents);
    return cfg;
  });

export default createRunOncePlugin(withQuietCast, 'with-quiet-cast', '1.0.0');
