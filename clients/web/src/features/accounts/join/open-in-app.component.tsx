import type { InviteToken } from '@kromatv/client/accounts';
import { deviceInfo } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Button } from '@kromatv/ui/kit';

const appLink = (invite: InviteToken) =>
  `kroma://join?${new URLSearchParams({ server: window.location.origin, invite }).toString()}`;

/** Takes an invited person on a phone or a tablet to the KROMA app, which opens
 * on the same invitation. Nothing on a computer. */
export function OpenInApp({ invite }: Readonly<{ invite: InviteToken }>) {
  const t = useT();
  if (deviceInfo(navigator.userAgent, '').kind !== 'mobile') {
    return null;
  }
  return (
    <Button
      variant="ghost"
      size="sm"
      icon="device-mobile"
      label={t('auth.openInApp')}
      onPress={() => window.location.assign(appLink(invite))}
    />
  );
}
