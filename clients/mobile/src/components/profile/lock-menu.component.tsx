import { Box, Button, styles, Text, useStyles } from '@kromatv/ui/kit';
import { Platform } from 'react-native';
import { BioSwitchRow, LockCard } from '#mobile/components/profile-lock.component';
import { ErrorBanner } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
import { canStoreBiometricPin } from '#mobile/lib/storage';
import { spacing, type } from '#mobile/lib/theme';
import type { ProfileLock } from './use-profile-lock.hook';

type LockProps = Readonly<{ lock: ProfileLock; hasPin: boolean }>;

function PinButtons({ lock, hasPin }: LockProps) {
  const s = useStyles(sDefinition);
  const t = useT();
  if (!hasPin) {
    return <Button label={t('account.setPin')} onPress={() => lock.begin({ kind: 'new' })} />;
  }
  return (
    <Box style={s.buttons}>
      <Button
        label={t('account.changePin')}
        onPress={() => lock.begin({ kind: 'current', goal: 'change' })}
      />
      <Button
        variant="glass"
        label={t('account.removePin')}
        onPress={() => lock.begin({ kind: 'current', goal: 'remove' })}
      />
    </Box>
  );
}

function BiometricCard({ lock, hasPin }: LockProps) {
  const t = useT();
  const label = t(Platform.OS === 'ios' ? 'account.biometricUnlockIos' : 'account.biometricUnlock');
  return (
    <LockCard
      title={label}
      sub={t(hasPin ? 'account.biometricUnlockSub' : 'account.biometricLockSub')}
    >
      <BioSwitchRow
        label={label}
        value={lock.biometric}
        disabled={lock.busy}
        onChange={lock.toggleBiometric}
      />
    </LockCard>
  );
}

/** How a profile is locked: its PIN, and biometrics on a phone that has them. */
export function LockMenu({ lock, hasPin }: LockProps) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Box style={s.body}>
      <LockCard title={t('account.pin')} sub={t(hasPin ? 'account.pinSubSet' : 'account.pinSub')}>
        <PinButtons lock={lock} hasPin={hasPin} />
      </LockCard>
      {canStoreBiometricPin() ? <BiometricCard lock={lock} hasPin={hasPin} /> : null}
      {lock.saved ? <Text style={s.saved}>{t('account.profileSaved')}</Text> : null}
      <ErrorBanner message={lock.error} />
    </Box>
  );
}

const sDefinition = styles({
  body: { gap: spacing.lg, p: spacing.md, ...boxed(contentWidth.form) },
  buttons: { gap: 10 },
  saved: { ...type.caption, color: 'accentText', textAlign: 'center' },
});
