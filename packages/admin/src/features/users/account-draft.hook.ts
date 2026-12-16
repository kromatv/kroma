import type { AdminUser } from '@kromatv/client/admin';
import type { LibraryId } from '@kromatv/client/media';
import { useState } from 'react';
import { usePermissionSet } from '#admin/shared/access/users-permissions';

/** What an account starts as in a form: its name, what it may do and the
 *  libraries it sees (`null` for every one). */
export type AccountStart = Pick<AdminUser, 'username' | 'permissions' | 'libraries'>;

/** The owner's changes to an account before they are sent; `body()` is them as
 *  the server takes them. */
export function useAccountDraft(start: AccountStart) {
  const [name, setName] = useState(start.username);
  const [perms, toggle] = usePermissionSet(start.permissions);
  const [granted, setGranted] = useState<readonly LibraryId[] | null>(start.libraries);
  const body = () => ({
    permissions: [...perms],
    username: name.trim(),
    libraries: granted === null ? null : [...granted],
  });
  return { name, setName, perms, toggle, granted, setGranted, body };
}

/** An account form's state, as `useAccountDraft` keeps it. */
export type AccountDraft = ReturnType<typeof useAccountDraft>;
