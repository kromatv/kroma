import { parseArgs } from 'node:util';
import { newInvitation } from '../worker/door/invitation';

const DAY_SECS = 24 * 60 * 60;

const { values } = parseArgs({
  options: {
    site: { type: 'string', default: 'https://plus.kroma.tv' },
    days: { type: 'string', default: '1' },
  },
});

const expiresAt = Math.floor(Date.now() / 1000) + Number(values.days) * DAY_SECS;
const { link, sql } = await newInvitation(values.site, expiresAt);

console.error(link);
console.log(sql);
