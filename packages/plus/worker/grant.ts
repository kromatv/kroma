import { hashOf, newLicenceId, newLicenceKey } from './licence-key';
import type { PlanId } from './plans';

/** What a licence nobody pays for is given with. */
export interface Grant {
  plan: PlanId;
  paidUntil: number | null;
  note: string;
}

/** A new licence as it is stored, column by column, and its key, shown once. */
export interface Granted {
  key: string;
  row: {
    id: string;
    key_hash: string;
    plan: PlanId;
    paid_until: number | null;
    note: string;
    created_at: number;
  };
}

/** Makes a licence nobody pays for. */
export async function newGrant({ plan, paidUntil, note }: Grant, now: number): Promise<Granted> {
  const key = newLicenceKey();
  return {
    key,
    row: {
      id: newLicenceId(),
      key_hash: await hashOf(key),
      plan,
      paid_until: paidUntil,
      note,
      created_at: now,
    },
  };
}

const literal = (value: string | number | null) =>
  typeof value === 'string' ? `'${value.replaceAll("'", "''")}'` : String(value);

/** The statement that stores a grant, for a database reached with `wrangler d1 execute`. */
export function grantSql({ row }: Granted): string {
  const columns = Object.keys(row).join(', ');
  const values = Object.values(row).map(literal).join(', ');
  return `INSERT INTO licences (${columns}) VALUES (${values})`;
}
