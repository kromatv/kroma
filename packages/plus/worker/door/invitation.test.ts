import { afterEach, expect, it, vi } from 'vitest';
import { DAY, NOW, service } from '../test-support';
import { newInvitation } from './invitation';
import { d1Keyring } from './keyring';
import { DOOR, device, send } from './test-support';

afterEach(() => vi.useRealTimers());

it('is a link whose token works once its statement ran, and is not in it', async () => {
  const plus = await service();
  const { id, publicKey } = await device();
  const { link, sql } = await newInvitation('https://plus.kroma.tv', NOW + DAY);
  const token = new URL(link).hash.slice(1);
  const fields = { invitation: token, credential: JSON.stringify({ id, response: { publicKey } }) };

  await plus.db.prepare(sql).run();
  const joined = await send(plus, { path: `${DOOR}/join`, fields });

  expect(link).toMatch(/^https:\/\/plus\.kroma\.tv\/operator\/door\/join#[\w-]{43}$/);
  expect(sql).not.toContain(token);
  expect(joined.status).toBe(303);
});

it('is forgotten the night after it is over', async () => {
  const plus = await service();
  const { sql } = await newInvitation('https://plus.kroma.tv', NOW + DAY);
  await plus.db.prepare(sql).run();
  const left = async () => (await plus.db.prepare('SELECT hash FROM invitations').all()).results;

  await d1Keyring(plus.db).prune(NOW);
  const before = await left();
  await d1Keyring(plus.db).prune(NOW + DAY);
  const after = await left();

  expect(before).toHaveLength(1);
  expect(after).toEqual([]);
});
