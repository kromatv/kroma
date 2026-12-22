import { InvitationMailDialog } from '@kromatv/admin';
import { InvitationRights } from '#web/features/setup/invitation-rights.component';
import type { People } from '#web/features/setup/people/use-people.hook';
import { AccountModuleHost } from '#web/modules/account-module-host.component';

/** The dialog the owner opened from the menu of an invitation, if any. */
export function PeopleDialogs({ people }: Readonly<{ people: People }>) {
  const { editing, mailing } = people;
  return (
    <>
      {editing ? (
        <InvitationRights
          rights={editing.permissions}
          onClose={() => people.setEditing(null)}
          onSave={(rights) => people.save(editing, rights)}
        />
      ) : null}
      {mailing ? (
        <AccountModuleHost>
          <InvitationMailDialog token={mailing.token} onClose={() => people.setMailing(null)} />
        </AccountModuleHost>
      ) : null}
    </>
  );
}
