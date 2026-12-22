import { z } from 'zod';
import type { D1Database } from '../database';

const Kept = z.object({ public_key: z.string() });

/** A passkey as it is kept: the id its device knows it by, and its public key. */
export interface Passkey {
  id: string;
  publicKey: string;
}

/** The passkeys the operator's page opens to. */
export interface Keyring {
  publicKeyOf(id: string): Promise<string | null>;
  /** Lets a passkey in, on an invitation that still runs and is spent by this. */
  add(passkey: Passkey, invitation: string, now: number): Promise<void>;
  /** Forgets the invitations nobody took. */
  prune(now: number): Promise<void>;
}

const LET_IN = `INSERT INTO passkeys (id, public_key, created_at)
  SELECT ?1, ?2, ?4 WHERE EXISTS (SELECT 1 FROM invitations WHERE hash = ?3 AND expires_at > ?4)`;

/** The keyring over the service's D1 database. */
export function d1Keyring(db: D1Database): Keyring {
  return {
    async publicKeyOf(id) {
      const { results } = await db
        .prepare('SELECT public_key FROM passkeys WHERE id = ?1')
        .bind(id)
        .all();
      return Kept.array().parse(results)[0]?.public_key ?? null;
    },
    async add({ id, publicKey }, invitation, now) {
      await db.batch([
        db.prepare(LET_IN).bind(id, publicKey, invitation, now),
        db.prepare('DELETE FROM invitations WHERE hash = ?1').bind(invitation),
      ]);
    },
    async prune(now) {
      await db.prepare('DELETE FROM invitations WHERE expires_at <= ?1').bind(now).run();
    },
  };
}
