import { useT } from '@kromatv/ui';
import { Button, IconWell, ListRow } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { NoteRow } from '#web/features/accounts/account/note-row.component';
import { SessionRow } from '#web/features/accounts/account/session-row.component';
import { useSignOutDevices } from '#web/features/accounts/account/use-sign-out-devices.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const SHOWN_AT_FIRST = 5;

type SignOutState = ReturnType<typeof useSignOutDevices>;

function DevicesHead({
  others,
  devices: { busy, signOut },
}: Readonly<{ others: number; devices: SignOutState }>) {
  const t = useT();
  return (
    <ListRow.Root>
      <ListRow.Label>{t('account.devices')}</ListRow.Label>
      <ListRow.Hint>{t('account.devicesDesc')}</ListRow.Hint>
      <ListRow.Leading>
        <IconWell name="devices" size="sm" tone="accent" />
      </ListRow.Leading>
      {others > 0 ? (
        <ListRow.Trailing>
          <Button
            variant="dangerGhost"
            size="sm"
            label={t('account.signOutOthers')}
            onPress={() => void signOut('others')}
            loading={busy === 'others'}
          />
        </ListRow.Trailing>
      ) : null}
    </ListRow.Root>
  );
}

function SignOutFailed({ failed }: Readonly<Pick<SignOutState, 'failed'>>) {
  const t = useT();
  if (!failed) {
    return null;
  }
  const said = failed === 'others' ? 'account.signOutOthersFailed' : 'form.submitFailed';
  return <NoteRow color="danger" text={t(said)} />;
}

/** Every device this account is signed in on: this one first, then the one
 * used most recently, with one action that signs all the others out. */
export function SessionsCard() {
  const t = useT();
  const { queries } = useWebRuntime();
  const { data: sessions = [], isPending } = useQuery(queries.userQueries.sessions());
  const [all, setAll] = useState(false);
  const devices = useSignOutDevices();
  const shown = all ? sessions : sessions.slice(0, SHOWN_AT_FIRST);
  return (
    <ListRow.Group size="md">
      <DevicesHead others={sessions.filter(({ current }) => !current).length} devices={devices} />
      <SignOutFailed failed={devices.failed} />
      {isPending ? <NoteRow text={t('common.loading')} /> : null}
      {shown.map((session) => (
        <SessionRow
          key={session.id}
          session={session}
          revoking={devices.busy === session.id}
          onRevoke={() => void devices.signOut(session.id)}
        />
      ))}
      {sessions.length > shown.length ? (
        <ListRow.Root onPress={() => setAll(true)} chevron={false}>
          <ListRow.Label>{t('account.sessionsShowAll', { count: sessions.length })}</ListRow.Label>
        </ListRow.Root>
      ) : null}
    </ListRow.Group>
  );
}
