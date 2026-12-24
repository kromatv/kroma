import { hasPermission, type Invite } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { Box, EmptyState, type IconName, ListRow, PageHeader, Section } from '@kromatv/ui/kit';
import { InviteForm } from '#web/features/accounts/invite/invite-form.component';
import { PendingInviteRow } from '#web/features/accounts/invite/pending-invite-row.component';
import { usePendingInvites } from '#web/features/accounts/invite/use-pending-invites.hook';
import { useAuth } from '#web/shared/lib/providers/auth';
import { PageFrame } from '#web/shared/ui';
import { SettingsColumn } from '#web/shared/ui/page/settings-column.component';
import { Unread } from '#web/shared/ui/page/unread.component';

interface NoticeProps {
  icon: IconName;
  title: string;
  hint?: string;
}

function Notice({ icon, title, hint }: Readonly<NoticeProps>) {
  return (
    <EmptyState.Root icon={icon} size="sm">
      <EmptyState.Title>{title}</EmptyState.Title>
      {hint ? <EmptyState.Hint>{hint}</EmptyState.Hint> : null}
    </EmptyState.Root>
  );
}

function PendingInvites({
  pending,
  onChange,
}: Readonly<{ pending: Invite[]; onChange: () => void }>) {
  const t = useT();
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.pendingInvites')}</Section.Title>
      </Section.Header>
      {pending.length === 0 ? (
        <Notice icon="mail" title={t('admin.invitesEmpty')} hint={t('admin.invitesEmptyHint')} />
      ) : null}
      {pending.length > 0 ? (
        <ListRow.Group>
          {pending.map((invite) => (
            <PendingInviteRow key={invite.token} invite={invite} onChange={onChange} />
          ))}
        </ListRow.Group>
      ) : null}
    </Section.Root>
  );
}

function Invitations() {
  const t = useT();
  const { pending, error, refresh } = usePendingInvites();
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('nav.inviteUser')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.inviteIntro')}</PageHeader.Subtitle>
      </PageHeader.Root>
      <Box mt={24}>
        <InviteForm onMade={refresh} />
      </Box>
      {error ? (
        <Box mt={28}>
          <Unread error={error} />
        </Box>
      ) : null}
      {pending ? <PendingInvites pending={pending} onChange={refresh} /> : null}
    </>
  );
}

export function InvitePage() {
  const t = useT();
  const { user } = useAuth();
  const allowed = user !== null && hasPermission(user, 'users.manage');
  return (
    <PageFrame>
      {allowed ? (
        <SettingsColumn>
          <Invitations />
        </SettingsColumn>
      ) : (
        <Notice icon="lock" title={t('admin.noUsersPermission')} />
      )}
    </PageFrame>
  );
}
