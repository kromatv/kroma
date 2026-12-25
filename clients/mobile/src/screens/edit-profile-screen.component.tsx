import { DeleteAccount, SettingsSection } from '@kromatv/app';
import { styles } from '@kromatv/ui/kit';
import { FormScroll } from '#mobile/components/form-scroll.component';
import { PageHeader } from '#mobile/components/page-header.component';
import { useAccountGone } from '#mobile/components/profile/account-gone.hook';
import { IdentityForm } from '#mobile/components/profile/identity-form.component';
import { PasswordForm } from '#mobile/components/profile/password-form.component';
import { PlaybackLanguages } from '#mobile/components/profile/playback-languages.component';
import { ProfilePhoto } from '#mobile/components/profile/profile-photo.component';
import { Screen } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';

export default function EditProfileScreen() {
  const t = useT();
  const accountGone = useAccountGone();

  return (
    <Screen padded={false} scrolls>
      <PageHeader title={t('account.title')} />
      <FormScroll style={s.body}>
        <ProfilePhoto />
        <SettingsSection title={t('account.sectionInfo')}>
          <IdentityForm />
        </SettingsSection>
        <SettingsSection title={t('account.sectionPrefs')}>
          <PlaybackLanguages />
        </SettingsSection>
        <SettingsSection title={t('account.sectionSecurity')}>
          <PasswordForm />
        </SettingsSection>
        <DeleteAccount onDeleted={() => void accountGone()} />
      </FormScroll>
    </Screen>
  );
}

const s = styles({
  body: { gap: spacing.lg, p: spacing.md, pb: spacing.xl * 2, ...boxed(contentWidth.form) },
});
