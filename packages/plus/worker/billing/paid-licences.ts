import type { D1Database } from '../database';
import { firstKeyOf, hashOf, newLicenceId } from '../licence-key';
import { GRACE_SECS } from '../standing';
import type { Paid } from './subscriptions';

const LEAVE_ENDED = `UPDATE licences SET server = NULL
  WHERE server = ?1 AND subscription IS NOT ?2 AND paid_until + renews * ?3 <= ?4`;

const RENEW = `INSERT INTO licences
    (id, key_hash, plan, paid_until, server, customer, renews, subscription, created_at)
  VALUES (?1, ?2, ?3, ?4,
    (SELECT ?5 WHERE NOT EXISTS (SELECT 1 FROM licences WHERE server = ?5)),
    ?6, ?7, ?8, ?9)
  ON CONFLICT (subscription) DO UPDATE SET plan = excluded.plan,
    paid_until = excluded.paid_until, customer = excluded.customer, renews = excluded.renews`;

const UNUSED = `SELECT id FROM licences
  WHERE subscription = ?1 AND key_hash = ?2 AND server IS NULL`;

/** Where paid licences are kept, and the seed their first keys come from. */
export interface Books {
  db: D1Database;
  seed: string;
}

/** Writes down what a subscription pays for: its licence, held by the server it was bought from
 *  the first time, and wherever its key took it after that. */
export async function writeDown({ db, seed }: Books, paid: Paid, now: number): Promise<void> {
  const { subscription, server, plan, paidUntil, customer, renews } = paid;
  const keyHash = await hashOf(await firstKeyOf(subscription, seed));
  await db.batch([
    db.prepare(LEAVE_ENDED).bind(server, subscription, GRACE_SECS, now),
    db
      .prepare(RENEW)
      .bind(
        newLicenceId(),
        keyHash,
        plan,
        paidUntil,
        server,
        customer,
        renews ? 1 : 0,
        subscription,
        now,
      ),
  ]);
}

/** The key of the licence `subscription` pays for while nobody has used it, `null` once a server
 *  holds it or its key was changed. */
export async function unusedKey({ db, seed }: Books, subscription: string): Promise<string | null> {
  const key = await firstKeyOf(subscription, seed);
  const { results } = await db
    .prepare(UNUSED)
    .bind(subscription, await hashOf(key))
    .all();
  return results.length > 0 ? key : null;
}
