import fs from 'node:fs';
import path from 'node:path';
import type { ConfigPlugin } from 'expo/config-plugins';
import { createRunOncePlugin, withDangerousMod } from 'expo/config-plugins';

const RULES = `# Kept by plugins/with-kept-gl.ts, see docs/reference/expo-gl.md
-keepclassmembers class expo.modules.gl.GLView {
  public <init>(android.content.Context, expo.modules.kotlin.AppContext);
}
-keepclassmembers class expo.modules.gl.GLContext {
  public void flush();
}
`;

/** The keep rules `src` of the Android app with what expo-gl looks up by name, and a release
 *  build strips: the constructor of its view, and the method its native half calls. */
export function keptGl(src: string): string {
  return src.includes(RULES) ? src : `${src.trimEnd()}\n\n${RULES}`;
}

const withKeptGl: ConfigPlugin = (config) =>
  withDangerousMod(config, [
    'android',
    (cfg) => {
      const rules = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      fs.writeFileSync(rules, keptGl(fs.readFileSync(rules, 'utf8')));
      return cfg;
    },
  ]);

export default createRunOncePlugin(withKeptGl, 'with-kept-gl', '1.0.0');
