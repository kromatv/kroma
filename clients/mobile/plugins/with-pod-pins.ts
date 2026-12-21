import fs from 'node:fs';
import path from 'node:path';
import type { ConfigPlugin } from 'expo/config-plugins';
import { createRunOncePlugin, withDangerousMod } from 'expo/config-plugins';

const PINS: Readonly<Record<string, string>> = {
  MMKV: '2.4.0',
  MMKVCore: '2.4.0',
  'google-cast-sdk': '4.8.4',
};

const MARKER = '# Pods pinned by plugins/with-pod-pins.ts, see docs/reference/ios-pod-pins.md';

const ANCHOR = 'use_expo_modules!';

/** The Podfile `src` with each pod of docs/reference/ios-pod-pins.md held at
 *  its version, declared once inside the app target. */
export function pinnedPodfile(src: string): string {
  if (src.includes(MARKER)) {
    return src;
  }
  if (!src.includes(ANCHOR)) {
    throw new Error(
      'with-pod-pins: could not find the Podfile anchor - the template changed, update the plugin.',
    );
  }
  const pods = Object.entries(PINS).map(([name, version]) => `  pod '${name}', '${version}'`);
  return src.replace(ANCHOR, [MARKER, ...pods, '', `  ${ANCHOR}`].join('\n'));
}

const withPodPins: ConfigPlugin = (config) =>
  withDangerousMod(config, [
    'ios',
    (cfg) => {
      const podfile = path.join(cfg.modRequest.platformProjectRoot, 'Podfile');
      fs.writeFileSync(podfile, pinnedPodfile(fs.readFileSync(podfile, 'utf8')));
      return cfg;
    },
  ]);

export default createRunOncePlugin(withPodPins, 'with-pod-pins', '1.0.0');
