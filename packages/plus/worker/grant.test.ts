import { expect, it } from 'vitest';
import { grantSql, newGrant } from './grant';
import { hashOf } from './licence-key';
import { d1Store } from './store';
import { database, NOW } from './test-support';

it.each([
  ['with no end', null],
  ['until a day', NOW],
])('stores a licence given from the command line, %s', async (_length, paidUntil) => {
  const db = database();
  const granted = await newGrant({ plan: 'plus-family', paidUntil, note: "a friend's" }, NOW);

  await db.prepare(grantSql(granted)).run();

  expect(await d1Store(db).withKey(await hashOf(granted.key))).toMatchObject({
    plan: 'plus-family',
    paidUntil,
    note: "a friend's",
    server: null,
  });
});
