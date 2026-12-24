import type { User } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { Box, Button, Field, Text } from '@kromatv/ui/kit';
import { StatusText } from '#web/features/accounts/account/ui';
import { useProfileForm } from '#web/features/accounts/account/use-profile-form.hook';
import { useAuth } from '#web/shared/lib/providers/auth';
import { SettingCard } from '#web/shared/ui/page/setting-card.component';

type ProfileFormState = ReturnType<typeof useProfileForm>;

interface FormProps {
  form: ProfileFormState;
}

function SaveNote({ status, error }: Readonly<Pick<ProfileFormState, 'status' | 'error'>>) {
  const t = useT();
  if (status === 'saved' || status === 'error') {
    return <StatusText status={status} error={error} />;
  }
  return (
    <Text variant="meta" color="textDim">
      {t('account.profileInfoHint')}
    </Text>
  );
}

function SaveBar({ form }: Readonly<FormProps>) {
  const t = useT();
  const saving = form.status === 'saving';
  return (
    <>
      <Box flex minW={160}>
        <SaveNote status={form.status} error={form.error} />
      </Box>
      <Button
        size="sm"
        label={saving ? t('common.saving') : t('common.save')}
        onPress={form.submit}
        loading={saving}
        disabled={!form.canSave}
      />
    </>
  );
}

function ProfileFields({ form: { typed, type } }: Readonly<FormProps>) {
  const t = useT();
  return (
    <Box row={{ base: false, md: true }} gap={18}>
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
      <SettingCard
        icon="user"
        title={t('account.sectionInfo')}
        description={t('account.profileInfoDesc')}
        footer={<SaveBar form={form} />}
      >
        <ProfileFields form={form} />
      </SettingCard>
    </form>
  );
}

/** The name and the address this account goes by, saved together. */
export function ProfileSection() {
  const { user } = useAuth();
  return user ? <ProfileForm user={user} /> : null;
}
