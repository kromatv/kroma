import { mkdirSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { AppleTv } from '../packages/trials/src/apps/apple-tv';

const [app = '', driver = ''] = process.argv.slice(2);
mkdirSync('trials/control', { recursive: true });
const tv = new AppleTv({ app, driver });
await tv.open();
await setTimeout(5000);
await tv.picture('trials/control/before.png');
await tv.search('pap');
await setTimeout(1500);
await tv.picture('trials/control/after.png');
await tv.close();
