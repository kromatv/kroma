import type { Invite, Permission } from '@kromatv/client/accounts';
import { useState } from 'react';
import { useInvitations } from '#web/features/setup/use-invitations.hook';

/** The open invitations, and the one whose rights the owner is changing or
 * that they are sending by mail, if any. */
export function usePeople() {
  const invitations = useInvitations();
  const [editing, setEditing] = useState<Invite | null>(null);
  const [mailing, setMailing] = useState<Invite | null>(null);
  const save = (invite: Invite, rights: Permission[]) => {
    setEditing(null);
    void invitations.change(invite.token, rights);
  };
  return { ...invitations, editing, setEditing, mailing, setMailing, save };
}

export type People = ReturnType<typeof usePeople>;
