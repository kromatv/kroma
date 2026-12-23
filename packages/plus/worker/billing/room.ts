import { z } from 'zod';
import type { D1Database } from '../database';
import { SOLD_PLANS, SoldPlanId, TERABYTE } from '../plans';
import { GRACE_SECS } from '../standing';
import type { Offers } from './offers';

const RUNNING = `SELECT plan, COUNT(*) AS held FROM licences
  WHERE plan <> 'unlimited' AND (paid_until IS NULL OR paid_until + renews * ?2 > ?1)
  GROUP BY plan`;

const Running = z.array(z.object({ plan: SoldPlanId, held: z.number() }));

/** The monthly traffic, in terabytes, that the licences which run may add up to. */
export const RoomTb = z.number().nonnegative().optional();

/** The offers whose monthly traffic still fits in `roomTb`, beside that of every licence that
 *  runs. All of them when there is no limit. */
export async function withRoom(
  offers: Offers,
  { db, roomTb }: { db: D1Database; roomTb?: number },
  now: number,
): Promise<Offers> {
  if (roomTb === undefined) {
    return offers;
  }
  const { results } = await db.prepare(RUNNING).bind(now, GRACE_SECS).all();
  const taken = Running.parse(results).reduce(
    (total, { plan, held }) => total + held * SOLD_PLANS[plan].monthlyBytes,
    0,
  );
  const free = roomTb * TERABYTE - taken;
  return new Map([...offers].filter(([plan]) => SOLD_PLANS[plan].monthlyBytes <= free));
}
