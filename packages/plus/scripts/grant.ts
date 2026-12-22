import { parseArgs } from 'node:util';
import { grantLicence } from '../worker/grant';
import { PlanId } from '../worker/plans';

const { values } = parseArgs({
  options: {
    plan: { type: 'string', default: 'unlimited' },
    until: { type: 'string' },
    note: { type: 'string', default: '' },
  },
});

const { key, sql } = await grantLicence({
  plan: PlanId.parse(values.plan),
  paidUntil: values.until ? Date.parse(values.until) / 1000 : null,
  note: values.note,
  now: Math.floor(Date.now() / 1000),
});

console.error(key);
console.log(sql);
