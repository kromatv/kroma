import { hashOf, newLicenceId, newLicenceKey } from './licence-key';
import type { PlanId } from './plans';

export interface Grant {
  plan: PlanId;
  paidUntil: number | null;
  note: string;
  now: number;
}

const quoted = (text: string) => `'${text.replaceAll("'", "''")}'`;

/** A new licence nobody pays for: its key, shown once, and the statement that stores it. */
export async function grantLicence(grant: Grant): Promise<{ key: string; sql: string }> {
  const key = newLicenceKey();
  const values = [
    quoted(newLicenceId()),
    quoted(await hashOf(key)),
    quoted(grant.plan),
    grant.paidUntil ?? 'NULL',
    quoted(grant.note),
    grant.now,
  ];
  return {
    key,
    sql: `INSERT INTO licences (id, key_hash, plan, paid_until, note, created_at) VALUES (${values.join(', ')})`,
  };
}
