import { DeleteAccount, SettingsSection } from '@kromatv/app';
import type { User } from '@kromatv/client/accounts';
import { SaveBar } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Field, styles } from '@kromatv/ui/kit';
import { useProfileForm } from '#web/features/accounts/account/use-profile-form.hook';
import { useAuth } from '#web/shared/lib/providers/auth';

type ProfileFormState = ReturnType<typeof useProfileForm>;

interface FormProps {
  form: ProfileFormState;
}

const s = styles({ fields: { gap: 18, '@md': { row: true } } });

function ProfileFields({ form: { typed, type } }: Readonly<FormProps>) {
  const t = useT();
  return (
    <Box style={s.fields}>
      <Box flex>
        <Field.Root label={t('auth.username')}>
          <Field.Input
            icon="at"
            value={typed.username}
            onValueChange={(username) => type({ username })}
            autoComplete="nickname"
          />
        </Field.Root>
      </Box>
      <Box flex>
        <Field.Root label={t('auth.email')}>
          <Field.Input
            type="email"
            icon="mail"
            value={typed.email}
            onValueChange={(email) => type({ email })}
          />
        </Field.Root>
      </Box>
    </Box>
  );
}

function ProfileForm({ user }: Readonly<{ user: User }>) {
  const t = useT();
  const form = useProfileForm(user);
  return (
    <form onSubmit={form.submit}>
      <SettingsSection title={t('account.sectionInfo')} hint={t('account.profileInfoHint')}>
        <ProfileFields form={form} />
      </SettingsSection>
      <SaveBar
        changed={form.canSave}
        busy={form.status === 'saving'}
        saved={form.status === 'saved'}
        error={form.error}
        onSave={form.submit}
      />
    </form>
  );
}

/** The name and the address this account goes by, saved together, then the way
 * to delete the account. */
export function ProfileSection() {
  const { user, logout } = useAuth();
  return user ? (
    <>
      <ProfileForm user={user} />
      <DeleteAccount onDeleted={() => void logout()} />
    </>
  ) : null;
}
