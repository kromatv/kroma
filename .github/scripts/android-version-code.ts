import { androidVersionCode } from '../../clients/android-build/version.ts';

const [build, formFactor] = process.argv.slice(2);
if (formFactor !== 'mobile' && formFactor !== 'tv') {
  console.error('usage: android-version-code.ts <build> mobile|tv');
  process.exit(1);
}

console.log(androidVersionCode(Number(build), formFactor));
