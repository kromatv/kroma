const ROLES = ['admin.roleOwner', 'admin.roleMember', 'admin.roleRestricted'] as const;

/** The catalog key of a role the server names. */
export type Role = (typeof ROLES)[number];

/** A role as the server names it, or a plain member for one this client does
 *  not know. */
export function roleKey(role: string): Role {
  return ROLES.find((key) => key === role) ?? 'admin.roleMember';
}
