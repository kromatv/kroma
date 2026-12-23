import { z } from 'zod';
import type { D1Database } from '../database';
import { relayStore } from '../fleet/relay-store';
import { SOLD_PLANS, SoldPlanId, TERABYTE } from '../plans';
import { GRACE_SECS } from '../standing';
import type { Offers } from './offers';

const RUNNING = `SELECT plan, COUNT(*) AS held FROM licences
  WHERE plan <> 'unlimited' AND (paid_until IS NULL OR paid_until + renews * ?2 > ?1)
  GROUP BY plan`;

const Running = z.array(z.object({ plan: SoldPlanId, held: z.number() }));

/** How many bytes a month may still be sold: what the relays carry, less what every licence that
 *  runs may use of it. */
export async function freeRoom(db: D1Database, now: number): Promise<number> {
  const { results } = await db.prepare(RUNNING).bind(now, GRACE_SECS).all();
  const taken = Running.parse(results).reduce(
    (total, { plan, held }) => total + held * SOLD_PLANS[plan].monthlyBytes,
    0,
  );
  return (await relayStore(db).roomTb(now)) * TERABYTE - taken;
}

/** The offers whose monthly traffic still fits on the relays. */
export async function withRoom(offers: Offers, db: D1Database, now: number): Promise<Offers> {
  const free = await freeRoom(db, now);
  return new Map([...offers].filter(([plan]) => SOLD_PLANS[plan].monthlyBytes <= free));
}
