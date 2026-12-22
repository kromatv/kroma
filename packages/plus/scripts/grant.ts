import { parseArgs } from 'node:util';
import { grantSql, newGrant } from '../worker/grant';
import { PlanId } from '../worker/plans';

const { values } = parseArgs({
  options: {
    plan: { type: 'string', default: 'unlimited' },
    until: { type: 'string' },
    note: { type: 'string', default: '' },
  },
});

const granted = await newGrant(
  {
    plan: PlanId.parse(values.plan),
    paidUntil: values.until ? Date.parse(values.until) / 1000 : null,
    note: values.note,
  },
  Math.floor(Date.now() / 1000),
);

console.error(granted.key);
console.log(grantSql(granted));
