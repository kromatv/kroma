import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const library = JSON.parse(gunzipSync(readFileSync(new URL('./library.json.gz', import.meta.url))).toString());
const session = { ...library.session, serverUrl: 'http://localhost:4040' };
console.log(
  JSON.stringify({
    'kroma.session': JSON.stringify(session),
    'kroma.accounts': JSON.stringify([session]),
    'kroma.servers': JSON.stringify([{ url: session.serverUrl, lastUsedAt: 1 }]),
  }),
);
