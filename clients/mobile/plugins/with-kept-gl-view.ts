import fs from 'node:fs';
import path from 'node:path';
import type { ConfigPlugin } from 'expo/config-plugins';
import { createRunOncePlugin, withDangerousMod } from 'expo/config-plugins';

const RULE = `# Kept by plugins/with-kept-gl-view.ts, see docs/reference/expo-gl.md
-keepclassmembers class expo.modules.gl.GLView {
  public <init>(android.content.Context, expo.modules.kotlin.AppContext);
}
`;

/** The keep rules `src` of the Android app with the constructor of `GLView`, which a release
 *  build strips although Expo makes the view by its name. */
export function keptGlView(src: string): string {
  return src.includes(RULE) ? src : `${src.trimEnd()}\n\n${RULE}`;
}

const withKeptGlView: ConfigPlugin = (config) =>
  withDangerousMod(config, [
    'android',
    (cfg) => {
      const rules = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      fs.writeFileSync(rules, keptGlView(fs.readFileSync(rules, 'utf8')));
      return cfg;
    },
  ]);

export default createRunOncePlugin(withKeptGlView, 'with-kept-gl-view', '1.0.0');
