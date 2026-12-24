import { expect, it } from 'vitest';
import { roleKey } from './users-role';

it.each([
  ['admin.roleOwner', 'admin.roleOwner'],
  ['admin.roleRestricted', 'admin.roleRestricted'],
  ['admin.roleCurator', 'admin.roleMember'],
])('reads %s as %s', (sent, shown) => {
  expect(roleKey(sent)).toBe(shown);
});
