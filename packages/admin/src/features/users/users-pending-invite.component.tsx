import { PERMISSIONS } from '@kromatv/core';
import { intlLocale } from '@kromatv/i18n';
import type { Invite } from '@kromatv/client/accounts';
import { useLocale, useT } from '@kromatv/ui';
import {
  type ControlSize,
  Icon,
  IconButton,
  ListRow,
  Row,
  styles,
  useBreakpoint,
  useStyles,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { useAdminHost } from '@kromatv/module-sdk';
import { invitationLink } from '#admin/features/users/invitation-link';
import { InvitationMailDialog } from '#admin/features/users/invitation-mail.component';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import { useHandOver } from '#admin/shared/platform/use-hand-over.hook';

const sDefinition = styles({
  dashed: { borderWidth: 1, borderColor: 'text/25', borderStyle: 'dashed' },
});

function MailInvite({
  token,
  control,
}: Readonly<{ token: Invite['token']; control?: ControlSize }>) {
  const t = useT();
  const [mailing, setMailing] = useState(false);
  return (
    <>
      <IconButton
        variant="ghost"
        control={control}
        icon="mail"
        label={t('admin.invitationMail')}
        onPress={() => setMailing(true)}
      />
      {mailing ? <InvitationMailDialog token={token} onClose={() => setMailing(false)} /> : null}
    </>
  );
}

interface PendingActionsProps {
  inv: Invite;
  onChange: () => void;
  control?: ControlSize;
}

function PendingActions({ inv, onChange, control }: Readonly<PendingActionsProps>) {
  const t = useT();
  const { client } = useAdminHost();
  const { origin } = useAdminPlatform();
  const { copied, give, face } = useHandOver();
  return (
    <Row gap={4}>
      <MailInvite token={inv.token} control={control} />
      <IconButton
        variant="ghost"
        control={control}
        icon={copied ? 'check' : face.icon}
        label={copied ? t('common.linkCopied') : t('admin.resend')}
        onPress={() => give(invitationLink({ url: null, token: inv.token }, origin))}
      />
      <IconButton
        variant="ghost"
        control={control}
        icon="x"
        label={t('admin.revoke')}
        onPress={() => void client.accounts.revokeInvite(inv.token).then(onChange)}
      />
    </Row>
  );
}

/** An invitation that creates an account and nobody has redeemed yet: what it
 * lets its account do, when it lapses, and the owner's ways to hand it over or
 * take it back. */
export function PendingInvite({ inv, onChange }: Readonly<{ inv: Invite; onChange: () => void }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const locale = useLocale();
  const phone = useBreakpoint() === 'base';
  const rights = PERMISSIONS.filter((p) => inv.permissions.includes(p.key)).map((p) =>
    t(p.labelKey),
  );
  return (
    <ListRow.Root size="md">
      <ListRow.Label>{rights.join(', ') || t('permissions.playback')}</ListRow.Label>
      <ListRow.Hint>
        {t('admin.expiresOn', {
          date: new Date(inv.expiresAt * 1000).toLocaleDateString(intlLocale(locale)),
        })}
      </ListRow.Hint>
      <ListRow.Leading>
        {phone ? null : (
          <Row center w={42} h={42} shrink={0} radius="circle" style={s.dashed}>
            <Icon name="mail" size={18} thickness={1.8} color="textDim" />
          </Row>
        )}
      </ListRow.Leading>
      <ListRow.Trailing>
        <PendingActions inv={inv} onChange={onChange} control={phone ? 'sm' : undefined} />
      </ListRow.Trailing>
    </ListRow.Root>
  );
}
