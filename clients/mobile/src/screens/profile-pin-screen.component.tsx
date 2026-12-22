import { PageHeader } from '#mobile/components/page-header.component';
import { LockMenu } from '#mobile/components/profile/lock-menu.component';
import { stepSubtitle } from '#mobile/components/profile/pin-steps';
import { useProfileLock } from '#mobile/components/profile/use-profile-lock.hook';
import { PinWizard } from '#mobile/components/profile-lock.component';
import { Screen } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import type { LockedProfile } from '#mobile/lib/profile-lock';
import { useSession } from '#mobile/lib/session';

/** Where a profile sets, changes or removes its PIN, and lets biometrics open
 *  it on this phone. */
export default function ProfilePinScreen() {
  const { user, serverUrl } = useSession();
  if (!user || !serverUrl) {
    return null;
  }
  return <ProfileLockPage profile={{ serverUrl, userId: user.id, hasPin: user.hasPin }} />;
}

function ProfileLockPage({ profile }: Readonly<{ profile: LockedProfile }>) {
  const t = useT();
  const lock = useProfileLock(profile);
  return (
    <Screen padded={false}>
      <PageHeader title={t('account.profileLock')} />
      {lock.step ? (
        <PinWizard
          subtitle={t(stepSubtitle(lock.step))}
          pin={lock.pin}
          busy={lock.busy}
          error={lock.error}
          onChange={lock.type}
          onCancel={lock.cancel}
        />
      ) : (
        <LockMenu lock={lock} hasPin={profile.hasPin} />
      )}
    </Screen>
  );
}
