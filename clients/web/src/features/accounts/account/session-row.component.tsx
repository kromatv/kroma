import type { SessionInfo } from '@kromatv/client/accounts';
import { type DeviceKind, deviceInfo } from '@kromatv/core';
import { useFormat, useT } from '@kromatv/ui';
import { Badge, Box, Button, Icon, type IconName, ListRow, Row } from '@kromatv/ui/kit';
import { useState } from 'react';
import { SessionFacts } from '#web/features/accounts/account/session-facts.component';

const DEVICE_ICON: Record<DeviceKind, IconName> = {
  tv: 'device-tv',
  mobile: 'device-mobile',
  desktop: 'device-desktop',
};

interface SessionProps {
  session: SessionInfo;
}

interface SessionRowProps extends SessionProps {
  revoking: boolean;
  onRevoke: () => void;
}

function useSummary({ app, lastSeen, address }: SessionInfo): string {
  const t = useT();
  const fmt = useFormat();
  const version = app
    ? t('account.appVersion', { version: app.version })
    : t('account.appVersionUnknown');
  return [version, fmt.elapsed(lastSeen), address].filter(Boolean).join(' · ');
}

function DeviceIcon({ kind }: Readonly<{ kind: DeviceKind }>) {
  return (
    <Box center w={38} h={38} radius="xs" border="border" bg="surface2">
      <Icon name={DEVICE_ICON[kind]} size={19} thickness={1.7} color="textMuted" />
    </Box>
  );
}

function DeviceName({ session, device }: Readonly<SessionProps & { device: string }>) {
  const t = useT();
  return (
    <Row wrap gap={8}>
      <ListRow.Label>{device}</ListRow.Label>
      {session.current ? <Badge tone="success">{t('account.thisDevice')}</Badge> : null}
      {session.outdated ? <Badge tone="warning">{t('account.appOutdated')}</Badge> : null}
    </Row>
  );
}

function SignOut({ revoking, onRevoke }: Readonly<Omit<SessionRowProps, 'session'>>) {
  const t = useT();
  return (
    <Box align="flex-start">
      <Button
        variant="dangerGhost"
        size="sm"
        icon="logout"
        label={t('account.signOutThisDevice')}
        onPress={onRevoke}
        loading={revoking}
      />
    </Box>
  );
}

/** One signed-in device. The row says which device and when; pressing it opens
 * everything the server knows about it, and the way to sign it out. */
export function SessionRow({ session, ...signOut }: Readonly<SessionRowProps>) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const { label: device, kind } = deviceInfo(session.userAgent, t('account.unknownDevice'));
  const summary = useSummary(session);
  return (
    <>
      <ListRow.Root
        label={t('account.sessionDetails', { device })}
        expanded={open}
        chevron={false}
        onPress={() => setOpen((was) => !was)}
      >
        <ListRow.Leading>
          <DeviceIcon kind={kind} />
        </ListRow.Leading>
        <DeviceName session={session} device={device} />
        <ListRow.Hint>{summary}</ListRow.Hint>
        <ListRow.Trailing>
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color="textMuted" />
        </ListRow.Trailing>
      </ListRow.Root>
      {open ? (
        <ListRow.Root>
          <Box flex minW={0} gap={18} py={4}>
            <SessionFacts session={session} device={device} />
            {session.current ? null : <SignOut {...signOut} />}
          </Box>
        </ListRow.Root>
      ) : null}
    </>
  );
}
