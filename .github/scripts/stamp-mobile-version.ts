// Must run before `expo prebuild`: the generated Gradle/pbxproj projects bake
// version/build values from app.json at generation time.
//
// The build number must be unique and always increasing (App Store Connect and
// Play both reject a repeat or a decrease). The run resolves one with
// `bun run ci version` (minutes since 2020-01-01 UTC) and passes it here, so
// every leg of a run stamps the same number.

import { readFileSync, writeFileSync } from 'node:fs';
import { androidVersionCode } from '../../clients/android-build/version.ts';

const [version = '', build] = process.argv.slice(2);
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(`usage: stamp-mobile-version.ts <x.y.z> <build> (got ${JSON.stringify(version)})`);
  process.exit(1);
}

const path = 'clients/mobile/app.json';
const config = JSON.parse(readFileSync(path, 'utf8'));
config.expo.version = version;
config.expo.ios.buildNumber = build;
config.expo.android.versionCode = androidVersionCode(Number(build), 'mobile');
writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`);

console.log(`app.json stamped: version ${version}, build ${build}`);
