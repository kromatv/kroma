import type { SavedServer } from '@kromatv/client/accounts';
import { describe, expect, it } from 'vitest';
import { serverLabel } from '#tv/app/server-label';

const SAVED: SavedServer[] = [
  { url: 'http://nas.local:4040', name: 'Home', lastUsedAt: 1 },
  { url: 'http://cabin.local:4040', name: '', lastUsedAt: 1 },
];

describe('what a server is called', () => {
  it.each([
    ['the name it was saved under, a trailing slash or not', 'http://nas.local:4040/', 'Home'],
    ['its host when it was saved without one', 'http://cabin.local:4040', 'cabin.local'],
    ['its host when it was never saved', 'http://10.0.0.8:4040', '10.0.0.8'],
    ['what was typed when that is no address', 'the nas', 'the nas'],
    ['nothing when there is none', null, null],
  ])('is %s', (_what, url, name) => {
    expect(serverLabel(SAVED, url)).toBe(name);
  });
});
