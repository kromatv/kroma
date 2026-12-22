import { apiErrorText } from '@kromatv/client';
import { isPassword } from '@kromatv/client/accounts';
import { Field } from '@kromatv/ui/kit';
import { useState } from 'react';
import { ProfileForm } from '#mobile/components/profile/profile-form.component';
import type { Note } from '#mobile/components/profile/profile-note.component';
import { useSaving } from '#mobile/components/profile/saving.hook';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';

const FIELDS = ['currentPassword', 'newPassword', 'confirmPassword'] as const;
const BLANK = { currentPassword: '', newPassword: '', confirmPassword: '' };

export function PasswordForm() {
  const t = useT();
  const client = useClient();
  const saving = useSaving();
  const [typed, setTyped] = useState(BLANK);
  const { currentPassword, newPassword, confirmPassword } = typed;

  const change = async (): Promise<Note> => {
    try {
      await client.accounts.changePassword(currentPassword, newPassword);
      setTyped(BLANK);
      return { text: t('account.profileSaved'), ok: true };
    } catch (error) {
      return { text: apiErrorText(error, t('account.saveFailed')), ok: false };
    }
  };

  const save = () => {
    if (newPassword === confirmPassword) {
      void saving.run(change);
      return;
    }
    saving.setNote({ text: t('account.passwordMismatch'), ok: false });
  };

  return (
    <ProfileForm
      variant="glass"
      label={t('account.updatePassword')}
      disabled={!currentPassword || !isPassword(newPassword)}
      saving={saving}
      onSave={save}
    >
      {FIELDS.map((name) => (
        <Field.Root
          key={name}
          label={t(`account.${name}`)}
          value={typed[name]}
          onValueChange={(value) => setTyped((was) => ({ ...was, [name]: value }))}
        >
          <Field.Input icon="lock" type="password" />
        </Field.Root>
      ))}
    </ProfileForm>
  );
}
