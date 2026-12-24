import { apiErrorText } from '@kromatv/client';
import { Field } from '@kromatv/ui/kit';
import { useState } from 'react';
import { ProfileForm } from '#mobile/components/profile/profile-form.component';
import type { Note } from '#mobile/components/profile/profile-note.component';
import { useSaving } from '#mobile/components/profile/saving.hook';
import { useT } from '#mobile/lib/i18n';
import { useClient, useSession } from '#mobile/lib/session';

interface Identity {
  username: string;
  email: string;
}

function identityOf(user: Partial<Identity> | null): Identity {
  return { username: user?.username ?? '', email: user?.email ?? '' };
}

function canSave(typed: Identity, kept: Identity): boolean {
  const changed = typed.username !== kept.username || typed.email !== kept.email;
  return changed && typed.username !== '' && typed.email !== '';
}

export function IdentityForm() {
  const t = useT();
  const saving = useSaving();
  const kept = identityOf(useSession().user);
  const [username, setUsername] = useState(kept.username);
  const [email, setEmail] = useState(kept.email);
  const identity = { username: username.trim(), email: email.trim() };
  const save = useSaveIdentity(identity);

  return (
    <ProfileForm
      label={t('common.save')}
      disabled={!canSave(identity, kept)}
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

function useSaveIdentity(identity: Identity) {
  const t = useT();
  const client = useClient();
  const { setUser } = useSession();

  return async (): Promise<Note> => {
    try {
      const { user } = await client.accounts.update(identity);
      setUser(user);
      return { text: t('account.profileSaved'), ok: true };
    } catch (error) {
      return { text: apiErrorText(error, t('account.saveFailed')), ok: false };
    }
  };
}
