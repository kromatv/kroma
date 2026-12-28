import { beforeEach, describe, expect, it } from 'vitest';
import { DAY, NOW, party, type Service, service } from '../test-support';
import { d1Ledger } from './ledger';
import { DRAWN_DAYS, overviewOf } from './overview';

const MONTH_START = '2027-01-01';

let plus: Service;

beforeEach(async () => {
  plus = await service();
});

const read = () => overviewOf(d1Ledger(plus.db), NOW);

const carried = (id: string, day: string, bytes: number) =>
  plus.db.prepare('INSERT INTO traffic VALUES (?1, ?2, ?3)').bind(id, day, bytes).run();

describe('what the operator page is drawn from', () => {
  it('is empty before the first licence', async () => {
    expect(await read()).toEqual({
      month: MONTH_START,
      usedBytes: 0,
      days: Array.from({ length: DRAWN_DAYS }, () => 0),
      states: { active: 0, slowed: 0, blocked: 0, ended: 0 },
      lines: [],
    });
  });

  it('adds up the month and counts the licences in each state', async () => {
    const full = await plus.grant('plus-home');
    const life = await plus.grant('unlimited');
    await plus.grant('plus-home', NOW - 30 * DAY);
    await plus.grant('plus-family', NOW - 30 * DAY);
    await carried(full.id, '2027-01-14', 1024 ** 4);
    await carried(life.id, '2027-01-02', 500);
    await carried(life.id, '2026-12-31', 9_000);

    const { usedBytes, states } = await read();

    expect(usedBytes).toBe(1024 ** 4 + 500);
    expect(states).toEqual({ active: 1, slowed: 1, blocked: 0, ended: 2 });
  });

  it('puts each day in its place, today last and the quiet ones at zero', async () => {
    const { id } = await plus.grant('unlimited');
    await carried(id, '2027-01-15', 3);
    await carried(id, '2027-01-14', 2);
    await carried(id, '2026-12-17', 1);
    await carried(id, '2026-12-16', 900);

    const days = (await read()).lines[0]?.days;

    expect(days).toHaveLength(DRAWN_DAYS);
    expect(days?.slice(-3)).toEqual([0, 2, 3]);
    expect(days?.[0]).toBe(1);
    expect(days?.reduce((total, bytes) => total + bytes, 0)).toBe(6);
  });

  it('adds up each day over every licence', async () => {
    const [one, other] = [await plus.grant('unlimited'), await plus.grant('unlimited')];
    await carried(one.id, '2027-01-15', 3);
    await carried(other.id, '2027-01-15', 4);
    await carried(other.id, '2027-01-14', 5);

    const { days } = await read();

    expect(days).toHaveLength(DRAWN_DAYS);
    expect(days.slice(-3)).toEqual([0, 5, 7]);
  });

  it('says which licence a server uses, without saying which server', async () => {
    const { key, id } = await plus.grant('plus-home');
    const free = await plus.grant('plus-home');
    await plus.ask(await party(), { act: 'activate', key });
    await plus.db.prepare('UPDATE licences SET note = NULL WHERE id = ?1').bind(id).run();

    const { lines } = await read();

    expect(lines.find((line) => line.id === id)).toMatchObject({ isInUse: true, note: '' });
    expect(lines.find((line) => line.id === free.id)).toMatchObject({
      isInUse: false,
      note: "a tester's",
    });
    expect(Object.keys(lines[0] ?? {})).not.toContain('server');
  });
});
