import { SettingsSection } from '@kromatv/app';
import type { SessionInfo } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { Button, ListRow } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { NoteRow } from '#web/features/accounts/account/note-row.component';
import { SessionRow } from '#web/features/accounts/account/session-row.component';
import { useSignOutDevices } from '#web/features/accounts/account/use-sign-out-devices.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const SHOWN_AT_FIRST = 5;

type SignOutState = ReturnType<typeof useSignOutDevices>;

function SignOutOthers({ devices: { busy, signOut } }: Readonly<{ devices: SignOutState }>) {
  const t = useT();
  return (
    <Button
      variant="glass"
      size="sm"
      label={t('account.signOutOthers')}
      onPress={() => void signOut('others')}
      loading={busy === 'others'}
    />
  );
}

function failureOf(failed: NonNullable<SignOutState['failed']>) {
  return failed === 'others' ? 'account.signOutOthersFailed' : 'form.submitFailed';
}

function DeviceList({
  sessions,
  devices,
}: Readonly<{ sessions: readonly SessionInfo[]; devices: SignOutState }>) {
  const t = useT();
  const [all, setAll] = useState(false);
  const shown = all ? sessions : sessions.slice(0, SHOWN_AT_FIRST);
  return (
    <ListRow.Group>
      {devices.failed ? <NoteRow color="danger" text={t(failureOf(devices.failed))} /> : null}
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

/** Every device this account is signed in on: this one first, then the one
 * used most recently, with one action that signs all the others out. */
export function SessionsCard() {
  const t = useT();
  const { queries } = useWebRuntime();
  const { data: sessions } = useQuery(queries.userQueries.sessions());
  const devices = useSignOutDevices();
  const others = sessions?.some(({ current }) => !current) ?? false;
  return (
    <SettingsSection
      title={t('account.devices')}
      hint={t('account.devicesDesc')}
      actions={others ? <SignOutOthers devices={devices} /> : null}
    >
      {sessions ? (
        <DeviceList sessions={sessions} devices={devices} />
      ) : (
        <ListRow.Group>
          <NoteRow text={t('common.loading')} />
        </ListRow.Group>
      )}
    </SettingsSection>
  );
}
