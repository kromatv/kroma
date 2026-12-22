import type { Invite } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { IconButton, ListRow, Menu } from '@kromatv/ui/kit';
import { rightsLine } from '#web/features/setup/people/rights';

interface InvitationMenuProps {
  onMail: () => void;
  onEdit: () => void;
  onRevoke: () => void;
}

function InvitationMenu({ onMail, onEdit, onRevoke }: Readonly<InvitationMenuProps>) {
  const t = useT();
  return (
    <Menu.Root label={t('setup.peopleMore')} align="end">
      <Menu.Trigger
        render={(bind) => (
          <IconButton
            ref={bind.ref}
            variant="ghost"
            diameter={32}
            glyph={16}
            icon="dots"
            label={t('setup.peopleMore')}
            onPress={bind.onPress}
          />
        )}
      />
      <Menu.Item icon="mail" label={t('setup.peopleMail')} onSelect={onMail} />
      <Menu.Item icon="pencil" label={t('setup.peopleRightsEdit')} onSelect={onEdit} />
      <Menu.Separator />
      <Menu.Item icon="trash" label={t('setup.peopleDelete')} tone="danger" onSelect={onRevoke} />
    </Menu.Root>
  );
}

interface InvitationRowProps extends InvitationMenuProps {
  invite: Invite;
  link: string;
}

/** An open invitation: what its account may do, and its link to copy. */
export function InvitationRow({ invite, link, ...menu }: Readonly<InvitationRowProps>) {
  const t = useT();
  const rights = rightsLine(invite.permissions, t);
  return (
    <ListRow.Root icon="link" label={rights} chevron={false}>
      <ListRow.Label>{rights}</ListRow.Label>
      <ListRow.Hint lines={1}>{link}</ListRow.Hint>
      <ListRow.Trailing>
        <IconButton
          variant="ghost"
          diameter={32}
          glyph={16}
          icon="copy"
          label={t('setup.peopleCopy')}
          onPress={() => void navigator.clipboard.writeText(link)}
        />
        <InvitationMenu {...menu} />
      </ListRow.Trailing>
    </ListRow.Root>
  );
}
