import type { User } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { type SyntheticEvent, useState } from 'react';
import { type ProfileDraft, profileChanges } from '#web/features/accounts/account/profile-changes';
import { useSave } from '#web/features/accounts/account/ui';
import { useAuth } from '#web/shared/lib/providers/auth';

export function useProfileForm(user: User) {
  const t = useT();
  const { client, updateUser } = useAuth();
  const [typed, setTyped] = useState<ProfileDraft>({ username: user.username, email: user.email });
  const { status, error, run } = useSave();
  const changes = profileChanges(user, typed);

  const submit = (event?: SyntheticEvent) => {
    event?.preventDefault();
    if (!changes) {
      return;
    }
    void run(async () => {
      const { user: saved } = await client.accounts.update(changes);
      const kept = { username: saved.username, email: saved.email };
      updateUser(kept);
      setTyped(kept);
    }, t('account.saveFailed'));
  };

  return {
    typed,
    type: (field: Partial<ProfileDraft>) => setTyped((was) => ({ ...was, ...field })),
    status,
    error,
    canSave: changes !== null,
    submit,
  };
}
