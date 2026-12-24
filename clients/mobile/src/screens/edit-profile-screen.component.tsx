import { styles, useStyles } from '@kromatv/ui/kit';
import { FormScroll } from '#mobile/components/form-scroll.component';
import { PageHeader } from '#mobile/components/page-header.component';
import { IdentityForm } from '#mobile/components/profile/identity-form.component';
import { PasswordForm } from '#mobile/components/profile/password-form.component';
import { PlaybackLanguages } from '#mobile/components/profile/playback-languages.component';
import { ProfilePhoto } from '#mobile/components/profile/profile-photo.component';
import { SettingsSection } from '#mobile/components/settings/settings-section.component';
import { Screen } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';

export default function EditProfileScreen() {
  const s = useStyles(sDefinition);
  const t = useT();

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
      </FormScroll>
    </Screen>
  );
}

const sDefinition = styles({
  body: { gap: spacing.lg, p: spacing.md, pb: spacing.xl * 2, ...boxed(contentWidth.form) },
});
