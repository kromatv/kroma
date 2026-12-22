import { KromaApiError } from '@kromatv/client';
import { Field } from '@kromatv/ui/kit';
import { useState } from 'react';
import { ProfileForm } from '#mobile/components/profile/profile-form.component';
import type { Note } from '#mobile/components/profile/profile-note.component';
import { useSaving } from '#mobile/components/profile/saving.hook';
import { useT } from '#mobile/lib/i18n';
import { useClient, useSession } from '#mobile/lib/session';

export function IdentityForm() {
  const t = useT();
  const saving = useSaving();
  const { user } = useSession();
  const [username, setUsername] = useState(user?.username ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const identity = { username: username.trim(), email: email.trim() };
  const save = useSaveIdentity(identity);

  return (
    <ProfileForm
      label={t('common.save')}
      disabled={!identity.username || !identity.email}
      saving={saving}
      onSave={() => void saving.run(save)}
    >
      <Field.Root label={t('auth.username')} value={username} onValueChange={setUsername}>
        <Field.Input icon="user" />
      </Field.Root>
      <Field.Root label={t('auth.email')} value={email} onValueChange={setEmail}>
        <Field.Input icon="mail" keyboardType="email-address" />
      </Field.Root>
    </ProfileForm>
  );
}

function useSaveIdentity(identity: { username: string; email: string }) {
  const t = useT();
  const client = useClient();
  const { setUser } = useSession();

  return async (): Promise<Note> => {
    try {
      const { user } = await client.accounts.update(identity);
      setUser(user);
      return { text: t('account.profileSaved'), ok: true };
    } catch (error) {
      const taken = error instanceof KromaApiError && error.status === 409;
      return { text: t(taken ? 'auth.emailTaken' : 'account.saveFailed'), ok: false };
    }
  };
}
