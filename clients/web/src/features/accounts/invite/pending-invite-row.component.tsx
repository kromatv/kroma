import { invitationLink } from '@kromatv/admin';
import type { Invite } from '@kromatv/client/accounts';
import { PERMISSIONS } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Badge, Box, Button, IconWell, Row, Surface, Text, useConfirm } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useCopied } from '#web/features/accounts/invite/use-copied.hook';
import { useExpiry } from '#web/features/accounts/invite/use-expiry.hook';
import { useRefusalNotice } from '#web/shared/lib/connection/use-refusal-notice.hook';
import { useAuth } from '#web/shared/lib/providers/auth';

interface RowProps {
  invite: Invite;
  onChange: () => void;
}

function CopyLink({ token }: Readonly<Pick<Invite, 'token'>>) {
  const t = useT();
  const { copied, copy } = useCopied();
  return (
    <Button
      variant="glass"
      size="sm"
      icon={copied ? 'check' : 'copy'}
      label={copied ? t('common.linkCopied') : t('common.copy')}
      onPress={() => void copy(invitationLink({ url: null, token }, window.location.origin))}
    />
  );
}

function useRevoke({ invite, onChange }: RowProps) {
  const t = useT();
  const confirm = useConfirm();
  const { client } = useAuth();
  const sayRefused = useRefusalNotice();
  const [revoking, setRevoking] = useState(false);
  const revoke = async () => {
    const sure = await confirm({
      title: t('admin.revoke'),
      message: t('admin.confirmRevokeInvite'),
      confirmLabel: t('admin.revoke'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!sure) {
      return;
    }
    setRevoking(true);
    await client.accounts.revokeInvite(invite.token).then(onChange, sayRefused);
    setRevoking(false);
  };
  return { revoking, revoke };
}

function Revoke(props: Readonly<RowProps>) {
  const t = useT();
  const { revoking, revoke } = useRevoke(props);
  return (
    <Button
      variant="danger"
      size="sm"
      label={t('admin.revoke')}
      loading={revoking}
      onPress={() => void revoke()}
    />
  );
}

function Summary({ invite, expiresOn }: Readonly<{ invite: Invite; expiresOn: string }>) {
  const t = useT();
  const rights = PERMISSIONS.filter((p) => invite.permissions.includes(p.key));
  const allowed = rights.map((p) => t(p.labelKey)).join(' · ');
  const by = invite.createdBy ? [t('admin.inviteBy', { name: invite.createdBy })] : [];
  return (
    <Box flex minW={180} gap={2}>
      <Text variant="label" lines={1}>
        {allowed || t('permissions.playback')}
      </Text>
      <Text variant="meta" color="textDim" lines={1}>
        {[expiresOn, ...by].join(' · ')}
      </Text>
    </Box>
  );
}

/** An invitation nobody has redeemed yet: what it allows, when it lapses, and
 * the ways to hand it over again or take it back. */
export function PendingInviteRow({ invite, onChange }: Readonly<RowProps>) {
  const t = useT();
  const expiry = useExpiry(invite.expiresAt);
  return (
    <Surface elevated pad="none" px={18} py={14}>
      <Row gap={14} align="center" wrap>
        <IconWell name="mail" size="sm" />
        <Summary invite={invite} expiresOn={expiry.on} />
        <Badge tone={expiry.left <= 1 ? 'warning' : 'neutral'}>
          {t('admin.inviteDaysLeft', { count: expiry.left })}
        </Badge>
        <Row gap={8} align="center">
          <CopyLink token={invite.token} />
          <Revoke invite={invite} onChange={onChange} />
        </Row>
      </Row>
    </Surface>
  );
}
