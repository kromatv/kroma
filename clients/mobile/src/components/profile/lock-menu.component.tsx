import { SettingLine } from '@kromatv/module-sdk';
import { Box, ListRow, styles, Switch, Text, useStyles } from '@kromatv/ui/kit';
import { Platform } from 'react-native';
import { SettingsSection } from '#mobile/components/settings/settings-section.component';
import { ErrorBanner } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
import { canStoreBiometricPin } from '#mobile/lib/storage';
import { spacing, type } from '#mobile/lib/theme';
import type { ProfileLock } from './use-profile-lock.hook';

type LockProps = Readonly<{ lock: ProfileLock; hasPin: boolean }>;

function ActRow({ label, onPress }: Readonly<{ label: string; onPress: () => void }>) {
  return (
    <ListRow.Root onPress={onPress}>
      <ListRow.Label>{label}</ListRow.Label>
    </ListRow.Root>
  );
}

function BiometricLine({ lock, hasPin }: LockProps) {
  const t = useT();
  const label = t(Platform.OS === 'ios' ? 'account.biometricUnlockIos' : 'account.biometricUnlock');
  const hint = t(hasPin ? 'account.biometricUnlockSub' : 'account.biometricLockSub');
  return (
    <SettingLine label={label} hint={hint}>
      <Switch
        label={label}
        checked={lock.biometric}
        disabled={lock.busy}
        onCheckedChange={lock.toggleBiometric}
      />
    </SettingLine>
  );
}

function LockRows({ lock, hasPin }: LockProps) {
  const t = useT();
  const ask = (goal: 'change' | 'remove') => () => lock.begin({ kind: 'current', goal });
  return (
    <ListRow.Group>
      {hasPin ? null : (
        <ActRow label={t('account.setPin')} onPress={() => lock.begin({ kind: 'new' })} />
      )}
      {hasPin ? <ActRow label={t('account.changePin')} onPress={ask('change')} /> : null}
      {hasPin ? <ActRow label={t('account.removePin')} onPress={ask('remove')} /> : null}
      {canStoreBiometricPin() ? <BiometricLine lock={lock} hasPin={hasPin} /> : null}
    </ListRow.Group>
  );
}

/** How a profile is locked: its PIN, and biometrics on a phone that has them. */
export function LockMenu({ lock, hasPin }: LockProps) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Box style={s.body}>
      <SettingsSection
        title={t('account.pin')}
        note={t(hasPin ? 'account.pinSubSet' : 'account.pinSub')}
      >
        <LockRows lock={lock} hasPin={hasPin} />
      </SettingsSection>
      {lock.saved ? <Text style={s.saved}>{t('account.profileSaved')}</Text> : null}
      <ErrorBanner message={lock.error} />
    </Box>
  );
}

const sDefinition = styles({
  body: { gap: spacing.lg, p: spacing.md, ...boxed(contentWidth.form) },
  saved: { ...type.caption, color: 'accentText', textAlign: 'center' },
});
