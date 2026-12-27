import { describe, expect, it } from 'vitest';
import { planSend } from './plan';
import { shelfOf } from './shelf';

const work = { locale: 'de', edits: {}, confirms: [], start: true };

describe('planSend', () => {
  it('writes no lock for a language started without a message', async () => {
    const shelf = shelfOf('loc', [
      { path: 'loc/i18n.json', body: '{ "source": "en" }' },
      { path: 'loc/en/nav.json', body: '{ "nav.home": "Home" }' },
    ]);

    const plan = await planSend(shelf, work);

    expect(plan.changes.map((change) => change.path)).toEqual(['loc/de/nav.json', 'loc/i18n.json']);
  });

  it('plans nothing on a branch whose i18n.json does not read', async () => {
    const shelf = shelfOf('loc', [{ path: 'loc/i18n.json', body: '{' }]);

    expect(await planSend(shelf, work)).toEqual({ changes: [], incomplete: [] });
  });
});
