import { fileURLToPath } from 'node:url';
import { kromaSite } from '@kromatv/bundler/site';
import { communityRegistries } from './src/lib/community-plugin.ts';

export default kromaSite(import.meta.url, {
  plugins: [communityRegistries(fileURLToPath(new URL('community.json', import.meta.url)))],
});
