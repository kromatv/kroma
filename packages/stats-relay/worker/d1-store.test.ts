import { describe, expect, it } from 'vitest';
import { database } from './database.fixture';
import { d1Store } from './d1-store';
import { ping, row } from './test-support';

const FIRST = 1_800_000_000;
const LATER = FIRST + 86_400;
const OTHER_ID = 'b'.repeat(64);

function collector() {
  const { db, sqlite } = database();
  return { store: d1Store(db), sqlite };
}

describe('a heartbeat written to the database', () => {
  it('is read back as the row it described', async () => {
    const { store } = collector();

    await store.upsert(ping(), 'CH', FIRST);

    expect(await store.all()).toEqual([
      row({ firstSeen: FIRST, lastSeen: FIRST, build: ping().build }),
    ]);
  });

  it('moves the last report and keeps the first one', async () => {
    const { store } = collector();
    await store.upsert(ping(), 'CH', FIRST);

    await store.upsert(ping({ version: '1.5.0' }), 'CH', LATER);

    expect(await store.all()).toMatchObject([
      { firstSeen: FIRST, lastSeen: LATER, version: '1.5.0' },
    ]);
  });

  it('keeps the country it knew when the edge can no longer tell', async () => {
    const { store } = collector();
    await store.upsert(ping(), 'CH', FIRST);

    await store.upsert(ping(), null, LATER);

    expect(await store.all()).toMatchObject([{ country: 'CH' }]);
  });

  it('stores what the operator dropped as absent, never as zero or as an empty list', async () => {
    const { store } = collector();
    const { clients: _c, locales: _l, modules: _m, users: _u, titles: _t, ...base } = ping();

    await store.upsert(base, null, FIRST);

    const [stored] = await store.all();
    expect(stored).toMatchObject({ id: base.id, country: null });
    expect(stored?.clients).toBeUndefined();
    expect(stored?.locales).toBeUndefined();
    expect(stored?.modules).toBeUndefined();
    expect(stored?.users).toBeUndefined();
    expect(stored?.titles).toBeUndefined();
  });

  it('keeps zeros and empty lists apart from what was not said', async () => {
    const { store } = collector();
    const empty = ping({
      clients: { tv: 0, mobile: 0, desktop: 0 },
      locales: [],
      modules: [],
      users: 0,
      titles: 0,
    });

    await store.upsert(empty, 'CH', FIRST);

    expect(await store.all()).toMatchObject([
      {
        clients: { tv: 0, mobile: 0, desktop: 0 },
        locales: [],
        modules: [],
        users: 0,
        titles: 0,
      },
    ]);
  });

  it('forgets a detail the operator stopped sharing', async () => {
    const { store } = collector();
    await store.upsert(ping(), 'CH', FIRST);
    const { clients: _c, modules: _m, ...less } = ping();

    await store.upsert(less, 'CH', LATER);

    const [stored] = await store.all();
    expect(stored?.clients).toBeUndefined();
    expect(stored?.modules).toBeUndefined();
    expect(stored?.locales).toEqual(ping().locales);
  });

  it('keeps no size and no build of a server on the banded shape', async () => {
    const { store } = collector();
    const { build: _b, ...older } = ping();

    await store.upsert({ ...older, schema: 2, users: '2-5', titles: '1k-4999' }, 'CH', FIRST);

    const [stored] = await store.all();
    expect(stored?.clients).toEqual(older.clients);
    expect(stored?.users).toBeUndefined();
    expect(stored?.titles).toBeUndefined();
    expect(stored?.build).toBeUndefined();
  });

  it('does not lift the flag the nightly sweep set', async () => {
    const { store } = collector();
    await store.upsert(ping(), 'CH', FIRST);
    await store.flag([ping().id]);

    await store.upsert(ping(), 'CH', LATER);

    expect(await store.all()).toMatchObject([{ flagged: true }]);
  });
});

describe('a row the database holds', () => {
  it('has no devices when one of the three counts is missing', async () => {
    const { store, sqlite } = collector();
    await store.upsert(ping(), 'CH', FIRST);
    await store.upsert(ping({ id: OTHER_ID }), 'CH', FIRST);
    sqlite.exec(`UPDATE instances SET clients_mobile = NULL WHERE id = '${OTHER_ID}'`);

    const rows = await store.all();

    expect(rows.find((each) => each.id === OTHER_ID)?.clients).toBeUndefined();
    expect(rows.find((each) => each.id === ping().id)?.clients).toEqual(ping().clients);
  });

  it.each([
    ['clients_tv', 'devices'],
    ['clients_desktop', 'devices'],
  ])('has no devices when %s is missing', async (column) => {
    const { store, sqlite } = collector();
    await store.upsert(ping(), 'CH', FIRST);
    sqlite.exec(`UPDATE instances SET ${column} = NULL`);

    const [stored] = await store.all();

    expect(stored?.clients).toBeUndefined();
  });

  it('reads a list that is not JSON as one nobody sent', async () => {
    const { store, sqlite } = collector();
    await store.upsert(ping(), 'CH', FIRST);
    sqlite.exec("UPDATE instances SET locales = 'fr-ch'");

    const [stored] = await store.all();

    expect(stored?.locales).toBeUndefined();
  });

  it('reads JSON that is not a list as an empty one, and drops what is not text', async () => {
    const { store, sqlite } = collector();
    await store.upsert(ping(), 'CH', FIRST);
    sqlite.exec(`UPDATE instances SET locales = '{}', modules = '["tv.kroma.vpn", 3, null]'`);

    const [stored] = await store.all();

    expect(stored?.locales).toEqual([]);
    expect(stored?.modules).toEqual(['tv.kroma.vpn']);
  });
});

describe('the rows an install is known by', () => {
  it('says whether an install already reported', async () => {
    const { store } = collector();
    await store.upsert(ping(), 'CH', FIRST);

    expect(await store.has(ping().id)).toBe(true);
    expect(await store.has(OTHER_ID)).toBe(false);
  });

  it('forgets one install and no other', async () => {
    const { store } = collector();
    await store.upsert(ping(), 'CH', FIRST);
    await store.upsert(ping({ id: OTHER_ID }), 'CH', FIRST);

    await store.forget(ping().id);

    expect((await store.all()).map((each) => each.id)).toEqual([OTHER_ID]);
  });

  it('prunes what was last heard from before the limit, and keeps what was heard at it', async () => {
    const { store } = collector();
    await store.upsert(ping(), 'CH', FIRST);
    await store.upsert(ping({ id: OTHER_ID }), 'CH', LATER);

    await store.prune(LATER);

    expect((await store.all()).map((each) => each.id)).toEqual([OTHER_ID]);
  });

  it('flags only the installs it was given', async () => {
    const { store } = collector();
    await store.upsert(ping(), 'CH', FIRST);
    await store.upsert(ping({ id: OTHER_ID }), 'CH', FIRST);

    await store.flag([OTHER_ID]);

    const flagged = (await store.all()).filter((each) => each.flagged);
    expect(flagged.map((each) => each.id)).toEqual([OTHER_ID]);
  });

  it('asks nothing of the database when there is nobody to flag', async () => {
    const { db } = database();
    const refusing = { ...db, batch: () => Promise.reject(new Error('an empty batch')) };

    await expect(d1Store(refusing).flag([])).resolves.toBeUndefined();
  });
});

describe('the published days', () => {
  it('are read back oldest first, with no size where too few reported one', async () => {
    const { store } = collector();
    const newer = { day: '2027-01-16', instances: 4, clients: 9, users: 7, titles: 100 };
    const older = { day: '2027-01-15', instances: 1, clients: 3, users: null, titles: null };

    await store.record(newer);
    await store.record(older);

    expect(await store.daily()).toEqual([older, newer]);
  });

  it('keep the last count when a day is swept twice', async () => {
    const { store } = collector();
    const day = '2027-01-15';
    await store.record({ day, instances: 1, clients: 3, users: null, titles: null });

    await store.record({ day, instances: 2, clients: 6, users: 5, titles: 90 });

    expect(await store.daily()).toEqual([{ day, instances: 2, clients: 6, users: 5, titles: 90 }]);
  });
});
